import UserBaseController from "@/features/user/controllers/user-base-controller.js";
import type { Request, Response } from "express";

class GetUserMeController extends UserBaseController {
  protected async module(req: Request, res: Response): Promise<Response> {
    const extracted = this.Utils.Token.extractAccess(req);
    const payload = extracted
      ? this.Utils.Token.verifyAccess(extracted.token)
      : null;

    if (!payload?.sub) {
      return this.respond(res, "UNAUTHORIZED", {
        message: this.msg.INVALID_ACCESS_TOKEN,
      });
    }

    const user = await this.Services.User.FindById.call({
      id: payload.sub,
    });

    if (!user) {
      return this.respond(res, "UNAUTHORIZED", {
        message: this.msg.USER_NOT_FOUND,
      });
    }

    return this.respond(res, "SUCCESS", {
      data: this.Utils.Mapper.toPublic(user),
    });
  }
}

export default GetUserMeController;
