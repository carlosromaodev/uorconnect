import {chromium} from "playwright";const b=await chromium.launch({channel:"chrome"});
for(const m of["lento","sem"]){const p=await(await b.newContext({viewport:{width:390,height:844}})).newPage();p.on("pageerror",e=>console.log(m,"ERR",e.message));
await p.route("**/api/**",async r=>{if(m==="sem")return r.fulfill({status:502,body:"x"});await new Promise(x=>setTimeout(x,4000));r.continue()});
await p.goto("http://127.0.0.1:5199/");await p.waitForTimeout(1200);await p.screenshot({path:`s18/${m}.png`});console.log(m,(await p.locator("#main").innerText()).slice(0,150));await p.waitForTimeout(7000);console.log(m,"depois",(await p.locator("#main").innerText()).slice(0,150))}
await b.close();
