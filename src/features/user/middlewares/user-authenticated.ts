import UserBaseMiddleware from "@/features/user/middlewares/user-base-middleware.js";
import type { NextFunction, Request, Response } from "express";

class AuthenticatedUser extends UserBaseMiddleware {
  protected async middleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    const extracted = this.Token.extractAccess(req);

    if (!extracted) {
      this.respond(res, "UNAUTHORIZED", {
        message: this.msg.AUTHENTICATION_REQUIRED,
      });
      return;
    }

    const decoded = this.Token.verifyAccess(extracted.token);

    if (!decoded?.sub) {
      this.respond(res, "UNAUTHORIZED", {
        message: this.msg.INVALID_ACCESS_TOKEN,
      });
      return;
    }

    // Reload from the database: the token is a snapshot from login time
    const user = await this.UserService.FindById.call({
      id: decoded.sub,
    });

    if (!user || user.status !== "ACTIVE") {
      this.respond(res, "UNAUTHORIZED", {
        message: this.msg.USER_NOT_FOUND_OR_INACTIVE,
      });
      return;
    }

    req.currentUser = user;
    next();
  }
}

export default AuthenticatedUser;
