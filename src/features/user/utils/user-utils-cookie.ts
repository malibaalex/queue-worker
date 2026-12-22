import { env } from "@/core/utils/utils-env.js";
import { Response, CookieOptions } from "express";

export interface CookieUtilsOptions {
  accessPath?: string;
  refreshPath?: string;
}

class CookieUtils {
  private readonly accessOptions: CookieOptions;
  private readonly refreshOptions: CookieOptions;

  constructor(options?: CookieUtilsOptions) {
    const base: CookieOptions = {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "strict",
    };
    this.accessOptions = {
      ...base,
      path: options?.accessPath ?? "/api",
    };
    this.refreshOptions = {
      ...base,
      path: options?.refreshPath ?? "/api/v1/auth",
    };
  }

  /**
   * Sets the access token HTTP-only cookie on the response.
   * Multiplies the environment expiration time by 1000 to convert seconds to milliseconds.
   */
  setAccessCookie(res: Response, token: string): void {
    res.cookie("access_token", token, {
      ...this.accessOptions,
      maxAge: env.JWT_ACCESS_SECRET_KEY_EXPIRES_IN * 1000,
    });
  }

  /**
   * Sets the refresh token HTTP-only cookie on the response.
   * Multiplies the environment expiration time by 1000 to convert seconds to milliseconds.
   */
  setRefreshCookie(res: Response, token: string): void {
    res.cookie("refresh_token", token, {
      ...this.refreshOptions,
      maxAge: env.JWT_REFRESH_SECRET_KEY_EXPIRES_IN * 1000,
    });
  }

  /**
   * Clears both access and refresh authentication cookies from the response.
   * Uses the predefined access and refresh options to ensure proper path matching.
   */
  clearAuthCookies(res: Response): void {
    res.clearCookie("access_token", this.accessOptions);
    res.clearCookie("refresh_token", this.refreshOptions);
  }
}

export default CookieUtils;
