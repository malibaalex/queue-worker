import UserRoutesV1 from "@/app/routes/v1/user-routes.js";
import { IRoute } from "@/types/app.js";

const routes: IRoute[] = [...Object.values(UserRoutesV1)];

export default routes;
