import { Router } from "express";
import { z } from "zod";
import argon2 from "argon2";
import { query, pool } from "./db.js";
const router = Router();
const registerSchema = z.object({
  organizationName: z.string().min(2).max(120),
  fullName: z.string().min(2).max(100),
  email: z.string().email().max(254).transform(v => v.toLowerCase()),
  password: z.string().min(12).max(128),
  countryCode: z.string().length(2).default("IN"),
  currency: z.string().length(3).default("INR")
});
router.post("/register", async (req, res, next) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid registration details", details: parsed.error.flatten() });
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const { organizationName, fullName, email, password, countryCode, currency } = parsed.data;
    const hash = await argon2.hash(password);
    const u = await c.query("INSERT INTO users(email,full_name,password_hash) VALUES($1,$2,$3) RETURNING id,email,full_name", [email,fullName,hash]);
    const o = await c.query("INSERT INTO organizations(name,country_code,currency) VALUES($1,$2,$3) RETURNING id,name", [organizationName,countryCode,currency]);
    await c.query("INSERT INTO memberships(organization_id,user_id,role) VALUES($1,$2,'owner')", [o.rows[0].id,u.rows[0].id]);
    await c.query("COMMIT");
    req.session.userId = u.rows[0].id; req.session.organizationId = o.rows[0].id;
    req.session.role = "owner"; req.session.email = email;
    res.status(201).json({ user: { id:u.rows[0].id, name:fullName, email }, organization:o.rows[0], role:"owner" });
  } catch (e:any) {
    await c.query("ROLLBACK");
    if (e.code === "23505") return res.status(409).json({ error: "An account with this email already exists" });
    next(e);
  } finally { c.release(); }
});
router.post("/login", async (req,res,next) => {
  const p = z.object({ email:z.string().email(), password:z.string().min(1), organizationId:z.string().uuid().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({error:"Invalid login details"});
  try {
    const u = await query("SELECT id,email,full_name,password_hash FROM users WHERE email=$1", [p.data.email.toLowerCase()]);
    if (!u.rowCount || !(await argon2.verify(u.rows[0].password_hash,p.data.password))) return res.status(401).json({error:"Invalid email or password"});
    const memberships = await query("SELECT m.organization_id,m.role,o.name FROM memberships m JOIN organizations o ON o.id=m.organization_id WHERE m.user_id=$1", [u.rows[0].id]);
    const m = memberships.rows.find(x => !p.data.organizationId || x.organization_id === p.data.organizationId);
    if (!m) return res.status(403).json({error:"No access to the requested organization"});
    req.session.regenerate(err => {
      if (err) return next(err);
      req.session.userId=u.rows[0].id; req.session.organizationId=m.organization_id;
      req.session.role=m.role; req.session.email=u.rows[0].email;
      res.json({user:{id:u.rows[0].id,name:u.rows[0].full_name,email:u.rows[0].email},organization:{id:m.organization_id,name:m.name},role:m.role});
    });
  } catch(e){next(e);}
});
router.post("/logout",(req,res)=>req.session.destroy(()=>{res.clearCookie("roadmaster.sid");res.status(204).end();}));
router.get("/me",async(req,res,next)=>{
  if(!req.session.userId || !req.session.organizationId) return res.status(401).json({error:"Not authenticated"});
  try {
    const r=await query("SELECT u.id,u.full_name,u.email,o.id organization_id,o.name organization_name,m.role FROM users u JOIN memberships m ON m.user_id=u.id JOIN organizations o ON o.id=m.organization_id WHERE u.id=$1 AND o.id=$2",[req.session.userId,req.session.organizationId]);
    if(!r.rowCount) return res.status(401).json({error:"Session is no longer valid"});
    const x=r.rows[0]; res.json({user:{id:x.id,name:x.full_name,email:x.email},organization:{id:x.organization_id,name:x.organization_name},role:x.role});
  } catch(e){next(e);}
});
export default router;
