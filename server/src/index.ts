import "dotenv/config";
import documents from "./documents.js";
import express from "express";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { pool } from "./db.js";
import auth from "./auth.js";
import resources, { runComplianceExpiryChecks } from "./resources.js";
const app=express();
app.disable("x-powered-by");
app.set("trust proxy",process.env.NODE_ENV==="production"?1:false);
app.use(helmet());
app.use(cors({origin:process.env.CLIENT_ORIGIN||"http://localhost:5173",credentials:true}));
app.use(express.json({limit:"1mb"}));
const PgStore=connectPgSimple(session);
app.use(session({
 name:"roadmaster.sid",store:new PgStore({pool,tableName:"user_sessions",createTableIfMissing:true}),
 secret:process.env.SESSION_SECRET||"development-only-change-me",
 resave:false,saveUninitialized:false,
 cookie:{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",maxAge:1000*60*60*12}
}));
app.use("/api/auth",rateLimit({windowMs:15*60*1000,limit:50,standardHeaders:true,legacyHeaders:false}),auth);
app.use("/api/documents", documents);
app.use("/api",resources);

app.get("/api/health",(_req,res)=>res.json({status:"ok",service:"RoadMaster API"}));
app.use((err:any,_req:any,res:any,_next:any)=>{console.error(err);res.status(500).json({error:"Internal server error"});});
// Run once at startup, then once every 24 hours. The endpoint can also
// trigger an organization-scoped check immediately for authorized admins.
const runScheduledComplianceCheck = () => {
  void runComplianceExpiryChecks().then((result) => {
    console.log("Compliance expiry check completed", result);
  }).catch((error) => {
    console.error("Compliance expiry check failed", error);
  });
};

const complianceStartupTimer = setTimeout(runScheduledComplianceCheck, 5000);
complianceStartupTimer.unref?.();
const complianceDailyTimer = setInterval(runScheduledComplianceCheck, 24 * 60 * 60 * 1000);
complianceDailyTimer.unref?.();

const port=Number(process.env.PORT||5000);
app.listen(port,()=>console.log(`RoadMaster API listening on ${port}`));
