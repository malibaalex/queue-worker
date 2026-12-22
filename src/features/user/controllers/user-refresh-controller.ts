import UserBaseController from "@/features/user/controllers/user-base-controller.js";
import type { Request, Response } from "express";

class RefreshUserController extends UserBaseController {
  protected async module(req: Request, res: Response): Promise<Response> {
    const refreshToken = this.Utils.Token.extractRefresh(req);
    const payload = refreshToken
      ? this.Utils.Token.verifyRefresh(refreshToken)
      : null;

    if (!refreshToken || !payload?.sub) {
      return this.reject(res, this.msg.INVALID_REFRESH_TOKEN);
    }

    const hashed = this.Utils.Token.hashRefresh(refreshToken);
    const stored = await this.Services.RefreshToken.FindByUserId.call({
      userId: payload.sub,
    });
    const current = stored?.find(
      (t) => t.token === hashed && t.expiresAt > new Date(),
    );

    if (!current) {
      return this.reject(res, this.msg.SESSION_EXPIRED);
    }

    const user = await this.Services.User.FindById.call({ id: payload.sub });

    if (!user || user.status !== "ACTIVE") {
      return this.reject(res, this.msg.USER_NOT_FOUND_OR_INACTIVE);
    }

    const newAccessToken = this.Utils.Token.signAccess({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      status: user.status,
    });
    const newRefreshToken = this.Utils.Token.signRefresh({ sub: user.id });

    await this.Services.RefreshToken.Rotate.call({
      oldToken: hashed,
      token: this.Utils.Token.hashRefresh(newRefreshToken),
      userId: user.id,
      expiresAt: new Date(
        Date.now() + this.env.JWT_REFRESH_SECRET_KEY_EXPIRES_IN * 1000,
      ),
    });

    this.Utils.Cookie.setAccessCookie(res, newAccessToken);
    this.Utils.Cookie.setRefreshCookie(res, newRefreshToken);

    return this.respond(res, "SUCCESS", {
      message: this.msg.SIGNED_IN,
    });
  }

  private reject(res: Response, message: string): Response {
    this.Utils.Cookie.clearAuthCookies(res);
    return this.respond(res, "UNAUTHORIZED", { message });
  }
}

export default RefreshUserController;
