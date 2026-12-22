import RateLimit from "@/core/base/base-rate-limit.js";
import BaseRoute from "@/core/base/base-route.js";
import Validator from "@/core/base/base-validator.js";
import UserControllers from "@/features/user/controllers/index.js";
import UserMiddlewares from "@/features/user/middlewares/index.js";
import { userRules } from "@/features/user/validators/user-validators-v1.js";

// Refresh/logout must live under /api/auth: the refresh cookie is scoped to that path
const AUTH_PATH = "/v1/auth";

const signUpLimit = RateLimit.create({ limit: 5, minutes: 15 });
const loginLimit = RateLimit.create({ limit: 5, minutes: 15 });
const refreshLimit = RateLimit.create({ limit: 20, minutes: 5 });

const UserRoutesV1 = [
  new BaseRoute(AUTH_PATH, {
    method: "post",
    route: "/signup",
    middlewares: [
      signUpLimit.middleware,
      Validator.use(...userRules.create),
      UserMiddlewares.CheckExistingEmail.handler,
    ],
    controller: UserControllers.SignUp,
  }),

  new BaseRoute(AUTH_PATH, {
    method: "post",
    route: "/signin",
    middlewares: [loginLimit.middleware, Validator.use(...userRules.signin)],
    controller: UserControllers.SignIn,
  }),

  new BaseRoute(AUTH_PATH, {
    method: "post",
    route: "/refresh",
    middlewares: [refreshLimit.middleware],
    controller: UserControllers.Refresh,
  }),

  new BaseRoute(AUTH_PATH, {
    method: "post",
    route: "/signout",
    controller: UserControllers.SignOut,
  }),

  new BaseRoute(AUTH_PATH, {
    method: "get",
    route: "/me",
    middlewares: [UserMiddlewares.AuthenticatedUser.handler],
    controller: UserControllers.GetMe,
  }),
];

export default UserRoutesV1;
