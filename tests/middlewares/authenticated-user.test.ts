import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import UserMiddlewares from "@/features/user/middlewares/index.js";
import { app } from "@tests/lib/app.js";
import {
  cookieHeader,
  makeToken,
  signIn,
  userDeps,
} from "@tests/lib/auth.js";
import { closeDb, prisma, resetDb } from "@tests/lib/db.js";
import { createUser } from "@tests/lib/factories.js";
import { createProbe } from "@tests/lib/probe.js";

let probe: ReturnType<typeof createProbe>;

describe("AuthenticatedUser middleware", () => {
  beforeEach(async () => {
    await resetDb();
    probe = createProbe("get", UserMiddlewares.AuthenticatedUser.handler);
  });
  afterAll(closeDb);

  it("attaches currentUser and calls next for a valid cookie token", async () => {
    const { user, password } = await createUser();
    const { accessToken } = await signIn(app, user.email, password);

    const res = await request(probe.app)
      .get("/probe")
      .set("Cookie", cookieHeader({ access_token: accessToken }));

    expect(res.status).toBe(200);
    expect(probe.reached).toHaveBeenCalledOnce();
    expect(res.body).toMatchObject({
      userId: user.id,
      status: "ACTIVE",
    });
  });

  it("accepts a valid Bearer token in Authorization header", async () => {
    const { user, password } = await createUser();
    const { accessToken } = await signIn(app, user.email, password);

    const res = await request(probe.app)
      .get("/probe")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(probe.reached).toHaveBeenCalledOnce();
    expect(res.body.userId).toBe(user.id);
  });

  it("returns 401 when no token is provided", async () => {
    const res = await request(probe.app).get("/probe");

    expect(res.status).toBe(401);
    expect(res.body.message).toBe(userDeps.msg.AUTHENTICATION_REQUIRED);
    expect(probe.reached).not.toHaveBeenCalled();
  });

  it.each([
    ["malformed token", "not-a-jwt"],
    ["expired token", undefined],
  ])("returns 401 for an %s", async (label, token) => {
    const { user } = await createUser();
    const jwtToken =
      label === "expired token"
        ? makeToken("access", user.id, { expiresIn: -10 })
        : token!;

    const res = await request(probe.app)
      .get("/probe")
      .set("Authorization", `Bearer ${jwtToken}`);

    expect(res.status).toBe(401);
    expect(res.body.message).toBe(userDeps.msg.INVALID_ACCESS_TOKEN);
    expect(probe.reached).not.toHaveBeenCalled();
  });

  it("returns 401 when the user no longer exists or is inactive", async () => {
    const { user, password } = await createUser();
    const { accessToken } = await signIn(app, user.email, password);

    await prisma.user.update({
      where: { id: user.id },
      data: { status: "SUSPENDED" },
    });

    const res = await request(probe.app)
      .get("/probe")
      .set("Cookie", cookieHeader({ access_token: accessToken }));

    expect(res.status).toBe(401);
    expect(res.body.message).toBe(userDeps.msg.USER_NOT_FOUND_OR_INACTIVE);
    expect(probe.reached).not.toHaveBeenCalled();
  });

  it("fails closed when user lookup throws", async () => {
    const { user, password } = await createUser();
    const { accessToken } = await signIn(app, user.email, password);
    vi.spyOn(userDeps.Services.User.FindById, "call").mockRejectedValueOnce(
      new Error("db error"),
    );

    const res = await request(probe.app)
      .get("/probe")
      .set("Cookie", cookieHeader({ access_token: accessToken }));

    expect(res.status).toBe(500);
    expect(probe.reached).not.toHaveBeenCalled();
  });
});