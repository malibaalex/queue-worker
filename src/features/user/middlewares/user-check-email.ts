import UserBaseMiddleware from "@/features/user/middlewares/user-base-middleware.js";
import type { NextFunction, Request, Response } from "express";

class CheckExistingUserEmail extends UserBaseMiddleware {
  protected async middleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    const { email } = req.body as { email: string };

    const user = await this.UserService.FindByEmail.call({ email });

    if (user) {
      this.respond(res, "CONFLICT", {
        message: this.msg.EMAIL_ALREADY_EXISTS,
      });
      return;
    }

    next();
  }
}

export default CheckExistingUserEmail;
