import BaseController from "@/core/base/base-controller.js";
import { env } from "@/core/utils/index.js";
import UserServices from "@/features/user/services/index.js";
import UserUtils, { USER_MSG } from "@/features/user/utils/index.js";

/**
- Shared dependencies for every user controller.
- Extend this instead of importing services and helpers one by one.
 */
abstract class UserBaseController extends BaseController {
  protected readonly env = env;
  protected readonly msg = USER_MSG;

  // services
  protected readonly Services = UserServices;

  // utils
  protected readonly Utils = UserUtils;
}

export default UserBaseController;
