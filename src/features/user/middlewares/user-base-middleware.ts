import BaseMiddleware from "@/core/base/base-middleware.js";
import User from "@/features/user/services/user/index.js";
import TokenUtils from "@/features/user/utils/user-utils-token.js";
import { USER_MSG } from "@/features/user/utils/user-utils-constant.js";

/**
 * Shared dependencies for every user/auth middleware.
 * Extend this instead of importing services and helpers one by one.
 */
abstract class UserBaseMiddleware extends BaseMiddleware {
  protected readonly msg = USER_MSG;

  // services
  protected readonly UserService = User;

  // helpers
  protected readonly Token = new TokenUtils();
}

export default UserBaseMiddleware;
