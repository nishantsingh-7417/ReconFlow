import type { PGlite } from "@electric-sql/pglite";
import { randomUUID } from "node:crypto";
import { localRpc } from "../../src/lib/db/local-bootstrap";

type Row = { id: string; code?: string; name?: string; unit_id?: string; vendor_id?: string; job_order_id?: string };
type DemoSnapshot = { units: Row[]; processes: Row[]; vendors: Row[]; materials: Row[]; job_order_lines: Row[] };
const date = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString().slice(0,10);

export async function seedDemo(db: PGlite) {
  const orgs = await localRpc<{name:string}[]>(db,"rf_memberships");
  if (orgs.length) return;
  const org = await localRpc<string>(db,"rf_create_org",["Punjab Knitwear Industries"]);
  const command = (action:string, payload:object) => localRpc<{id:string}>(db,"rf_command",[org,randomUUID(),action,JSON.stringify(payload)]);
  let s = await localRpc<DemoSnapshot>(db,"rf_snapshot",[org]);
  const kg = s.units.find(u => u.code==="kg")!;
  const pc = s.units.find(u => u.code==="pc")!;
  const vendorNames = ["Ludhiana Dye Works","Satluj Knitting Co.","Arora Embroidery","Northstar Finishing","Malwa Fabric Processors","Gill Wash House","Punjab Print Studio","Kohinoor Stitching","Blue Loom Industries","Five Rivers Textiles","Shivam Cutting Works","Crescent Processing"];
  const materials = ["Cotton single jersey","Cotton rib","Organic interlock","Polyester pique","Fleece knit","Cotton yarn 30s","Melange jersey","Viscose knit","Grey cotton fabric","French terry","Dyed rib fabric","Cotton twill","Kids polo panels","T-shirt cut panels","Polo shirts","Hoodie panels","Collar rib","Cuff sets","Woven labels","Finished garments"];
  for (let i=0; i<vendorNames.length; i++) {
    await command("vendor",{code:"V-"+String(i+1).padStart(3,"0"),name:vendorNames[i],city:i%3===0?"Ludhiana":"Tiruppur",state:i%3===0?"Punjab":"Tamil Nadu",contact:"Demo contact",default_rate:45,loss_tolerance:5});
  }
  for (let i=0; i<materials.length; i++) {
    await command("material",{code:"MAT-"+String(i+1).padStart(3,"0"),name:materials[i],category:i<12?"Greige fabric":"Garments",unit_id:i<12?kg.id:pc.id,material_value:i<12?350:180});
  }
  s=await localRpc<DemoSnapshot>(db,"rf_snapshot",[org]);
  const vendors=s.vendors.sort((a,b)=>(a.code??"").localeCompare(b.code??""));
  const mats=s.materials.sort((a,b)=>(a.code??"").localeCompare(b.code??""));
  const processes=s.processes.slice(0,8);
  const jobs: {id:string;index:number;day:number}[]=[];
  for(let i=0;i<50;i++){
    const day=100-Math.floor(i*1.9);
    const v=vendors[i%vendors.length], m=mats[i%mats.length], p=processes[i%processes.length];
    const quantity=1000+i*20;
    const agreement=i<20?await command("agreement",{vendor_id:v.id,process_id:p.id,material_id:m.id,unit_id:m.unit_id,starts_on:date(110),rate:45,billing_basis:"accepted",loss_tolerance:5}):null;
    const job=await command("job",{vendor_id:v.id,material_id:m.id,process_id:p.id,agreement_id:agreement?.id,quantity,rate:45,allowed_loss:5,allowed_gain:2,billing_basis:"accepted",issue_date:date(day),due_date:date(day-10),lot:"LOT-"+(1200+i),priority:i%9===0?"high":"normal"});
    jobs.push({id:job.id,index:i,day});
  }
  s=await localRpc<DemoSnapshot>(db,"rf_snapshot",[org]);
  for (const {id,index:i,day} of jobs) {
    const line=s.job_order_lines.find(x=>x.job_order_id===id)!;
    if(i%11===0)continue;
    await command("approve",{job_id:id});
    const quantity=1000+i*20;
    await command("issue",{job_id:id,line_id:line.id,quantity,posted_on:date(day)});
    if(i%5===0)continue;
    const received=i%4===0?Math.floor(quantity*.6):Math.floor(quantity*(i%3===0?.92:.97));
    const rejected=i%6===0?10:0;
    await command("receipt",{job_id:id,line_id:line.id,quantity:received,accepted:received-rejected,rejected,posted_on:date(Math.max(0,day-3))});
    if(i%4!==0){
      await command("complete",{job_id:id,confirmation:"Fictional demonstration completion"});
      if(i%2===0){
        const invoice={job_id:id,line_id:line.id,number:"DEMO-INV-"+(i+1),invoice_date:date(Math.max(0,day-2)),quantity:received-rejected,rate:i%6===0?49:45,tax:0};
        await command("invoice",invoice);
        if(i===2||i===6)await command("invoice",invoice);
      }
    }
  }
}
