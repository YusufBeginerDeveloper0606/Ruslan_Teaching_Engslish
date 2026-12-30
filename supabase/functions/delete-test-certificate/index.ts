import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(d:unknown,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const auth=req.headers.get("Authorization");if(!auth)return json({error:"Unauthorized"},401);
 const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const user=createClient(url,anon,{global:{headers:{Authorization:auth}}});
 const {data:u,error:ue}=await user.auth.getUser();if(ue||!u.user)return json({error:"Unauthorized"},401);
 const db=createClient(url,service);
 const {data:a}=await db.from("certificate_admins").select("user_id").eq("user_id",u.user.id).maybeSingle();
 if(!a)return json({error:"Admin access required"},403);
 let body:any;try{body=await req.json();}catch{return json({error:"Invalid JSON"},400);}
 const id=String(body?.certificate_id??"").trim();if(!id)return json({error:"Certificate ID required"},400);
 const {data:c,error:ce}=await db.from("certificates").select("id,is_test,image_path,student_name").eq("certificate_id",id).maybeSingle();
 if(ce||!c)return json({error:"Certificate not found"},404);
 const legacyDemo=/^Test Student(?:2)?$/i.test(String(c.student_name||"").trim());
 if(c.is_test!==true&&!legacyDemo)return json({error:"Удалять можно только тестовые сертификаты."},403);
 const {error:ae}=await db.from("certificate_audit").delete().eq("certificate_id",c.id);
 if(ae)return json({error:"Не удалось удалить историю тестового сертификата",details:ae.message},500);
 const {error:de}=await db.from("certificates").delete().eq("id",c.id);
 if(de)return json({error:"Не удалось удалить тестовый сертификат",details:de.message},500);
 if(c.image_path){const {error:se}=await db.storage.from("certificate-images").remove([c.image_path]);if(se)return json({error:"Сертификат удалён, но файл изображения остался в Storage",details:se.message},200);}
 return json({success:true,certificate_id:id});
});
