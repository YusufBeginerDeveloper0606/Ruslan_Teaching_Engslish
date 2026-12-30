import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"GET, OPTIONS"};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="GET")return json({error:"Method not allowed"},405);
 const id=new URL(req.url).searchParams.get("id")?.trim();
 const url=Deno.env.get("SUPABASE_URL")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const db=createClient(url,service);
 let query=db.from("certificates")
  .select("certificate_id,student_name,level,assessment_date,issue_date,status,public_name_consent,public_scores_consent,reading,listening,writing,speaking,overall,is_test,image_path,created_at")
  .eq("is_test",false).eq("public_name_consent",true)
  .order("created_at",{ascending:false}).limit(200);
 if(id){if(id.length>40)return json({error:"Invalid certificate ID"},400);query=query.eq("certificate_id",id);}
 const {data:rows,error}=await query;
 if(error)return json({error:"Could not load certificates",details:error.message},500);
 if(id&&!rows?.length)return json({error:"Сертификат не найден или не разрешён к публичному показу."},404);
 const output=[];
 for(const c of rows??[]){
  let image_url:string|null=null;
  if(c.image_path){
   const {data:signed,error:signError}=await db.storage.from("certificate-images").createSignedUrl(c.image_path,3600);
   if(!signError&&signed?.signedUrl)image_url=signed.signedUrl;
  }
  output.push({certificate_id:c.certificate_id,student_name:c.student_name,level:c.level,assessment_date:c.assessment_date,issue_date:c.issue_date,status:c.status,image_url,
   scores:c.public_scores_consent?{reading:c.reading,listening:c.listening,writing:c.writing,speaking:c.speaking,overall:c.overall}:null});
 }
 return json(id?output[0]:{certificates:output});
});
