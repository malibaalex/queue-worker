import UserBaseController from "@/features/user/controllers/user-base-controller.js";
import { SignInInput } from "@/features/user/validators/user-validators-v1.js";
import type { Request, Response } from "express";

class SignInUserController extends UserBaseController {
  protected async module(req: Request, res: Response): Promise<Response> {
    const { email, password } = req.body as SignInInput;

    const user = await this.Services.User.FindByEmail.call({ email });

    if (!user || !(await this.Utils.Password.verify(user.password, password))) {
      return this.respond(res, "UNAUTHORIZED", {
        message: this.msg.INVALID_CREDENTIALS,
      });
    }

    if (user.status !== "ACTIVE") {
      return this.respond(res, "FORBIDDEN", {
        message: this.msg.ACCOUNT_INACTIVE,
      });
    }

    const accessToken = this.Utils.Token.signAccess({
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      status: user.status,
    });
    const refreshToken = this.Utils.Token.signRefresh({ sub: user.id });

    await this.Services.RefreshToken.Save.call({
      token: this.Utils.Token.hashRefresh(refreshToken),
      userId: user.id,
      expiresAt: new Date(
        Date.now() + this.env.JWT_REFRESH_SECRET_KEY_EXPIRES_IN * 1000,
      ),
    });

    this.Utils.Cookie.setAccessCookie(res, accessToken);
    this.Utils.Cookie.setRefreshCookie(res, refreshToken);

    return this.respond(res, "SUCCESS", {
      message: this.msg.SIGNED_IN,
      data: this.Utils.Mapper.toPublic(user),
    });
  }
}

export default SignInUserController;
