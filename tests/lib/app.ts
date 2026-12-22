import App from "@/app/app.js";
import routes from "@/app/routes/index.js";

export const app = new App(routes).instance;
