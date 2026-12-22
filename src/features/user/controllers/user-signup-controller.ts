import UserBaseController from "@/features/user/controllers/user-base-controller.js";
import { CreateUserInput } from "@/features/user/validators/user-validators-v1.js";
import type { Request, Response } from "express";

class SignUpUserController extends UserBaseController {
  protected async module(req: Request, res: Response): Promise<Response> {
    const { email, fullName, password } = req.body as CreateUserInput;

    const user = await this.Services.User.Create.call({
      email,
      fullName,
      password: await this.Utils.Password.hash(password),
    });

    if (!user) {
      return this.respond(res, "SERVER_ERROR");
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

    return this.respond(res, "CREATED", {
      message: this.msg.SIGNED_UP,
      data: this.Utils.Mapper.toPublic(user),
    });
  }
}

export default SignUpUserController;
