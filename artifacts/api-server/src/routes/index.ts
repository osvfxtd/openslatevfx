import { Router, type IRouter } from "express";
import healthRouter from "./health";
import projectsRouter from "./projects";
import servicesRouter from "./services";
import careersRouter from "./careers";
import contactRouter from "./contact";
import adminRouter from "./admin";
import settingsRouter from "./settings";
import teamRouter from "./team";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/projects", projectsRouter);
router.use("/services", servicesRouter);
router.use("/careers", careersRouter);
router.use("/contact", contactRouter);
router.use("/admin", adminRouter);
router.use("/settings", settingsRouter);
router.use("/team", teamRouter);

export default router;
