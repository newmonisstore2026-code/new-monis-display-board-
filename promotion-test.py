from playwright.sync_api import sync_playwright, expect
import pathlib, tempfile, shutil, threading, http.server, functools
with tempfile.TemporaryDirectory() as root, sync_playwright() as pw:
    shutil.copytree('v11',root,dirs_exist_ok=True)
    pathlib.Path(root,'sdk.js').write_text("""
    const supabase={createClient:()=>({
      auth:{
        getSession:async()=>({data:{session:null}}),
        signInWithPassword:async({email,password})=>{
          if(email!=='tester@example.invalid'||password!=='fixture')throw Error('Rejected')
          return {data:{}}
        },
        getUser:async()=>({data:{user:{email:'tester@example.invalid',app_metadata:{nm_display_role:'admin'}}}}),
        signOut:async()=>({})
      },
      storage:{from:()=>({list:async()=>({data:[]})})},
      rpc:async(name,args)=>{
        if(name==='nm_v11_test') return {data:{items:window.fixture||[],revision:"test"}};
        if(!args.candidate) return {data:window.liveID||"old"};
        window.calls=(window.calls||0)+1;
        window.liveID=args.candidate;
        return {data:args.candidate};
      }
    })}
    """)
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=root))
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p=b.new_page(service_workers="block",viewport={"width":360,"height":800})
    p.set_default_timeout(5000)
    p.route("https://raw.githubusercontent.com/**",lambda r:r.abort())
    p.goto("http://127.0.0.1:"+str(srv.server_port))
    p.fill("#username","tester@example.invalid")
    p.fill("#pass","fixture")
    p.click("#login .primary")
    p.select_option("#branch","Panadura")
    expect(p.locator("#promote")).to_be_hidden()
    p.select_option("#branch","Maggona")
    p.click("#promote")
    expect(p.locator("#notice")).to_contain_text("TEST first")
    p.evaluate("""async()=>{const blob=new Blob(["fixture"]),path=(await hash(blob))+".jpg"; await cache(path,blob); draft=[{path,seconds:10}];window.fixture=draft;render()}""")
    p.click("#promote")
    p.click("button[value=cancel]")
    assert not p.evaluate("window.calls")
    p.click("#promote")
    p.click("button[value=send]")
    expect(p.locator("#notice")).to_contain_text("Published to Maggona")
    p.click("#promote")
    expect(p.locator("#notice")).to_contain_text("Already live")
    assert p.evaluate("window.calls")==1
    print("PASS Maggona-only gate, draft rejection, cancel, confirm and duplicate")
