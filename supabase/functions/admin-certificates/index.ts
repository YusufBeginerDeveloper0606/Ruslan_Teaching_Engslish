import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"GET, OPTIONS"};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="GET")return json({error:"Method not allowed"},405);
 const auth=req.headers.get("Authorization");if(!auth)return json({error:"Unauthorized"},401);
 const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}}});
 const {data:userData,error:userError}=await userClient.auth.getUser();
 if(userError||!userData.user)return json({error:"Unauthorized"},401);
 const db=createClient(url,service);
 const {data:admin}=await db.from("certificate_admins").select("user_id").eq("user_id",userData.user.id).maybeSingle();
 if(!admin)return json({error:"Admin access required"},403);
 const {data:certificates,error}=await db.from("certificates")
  .select("id,certificate_id,student_name,level,assessment_date,issue_date,overall,status,created_at,is_test,image_path,public_name_consent")
  .order("created_at",{ascending:false}).limit(200);
 if(error)return json({error:"Could not load certificates",details:error.message},500);
 return json({certificates:certificates??[]});
});
