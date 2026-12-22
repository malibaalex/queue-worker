import UserBaseController from "@/features/user/controllers/user-base-controller.js";
import type { Request, Response } from "express";

class SignUserOutController extends UserBaseController {
  protected async module(req: Request, res: Response): Promise<Response> {
    const refreshToken = this.Utils.Token.extractRefresh(req);

    if (refreshToken) {
      await this.Services.RefreshToken.Revoke.call({
        token: this.Utils.Token.hashRefresh(refreshToken),
      });
    }

    this.Utils.Cookie.clearAuthCookies(res);

    return this.respond(res, "SUCCESS", {
      message: this.msg.SIGNED_OUT,
    });
  }
}

export default SignUserOutController;
