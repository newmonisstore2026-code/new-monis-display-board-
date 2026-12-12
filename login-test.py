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
      rpc:async()=>({data:{items:[]}})
    })}
    """)
    srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=root))
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    b=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    for preset in [False,True]:
        p=b.new_page(service_workers='block')
        if preset:
            with open(root+'/config.js','a') as f:f.write("TEST.deviceAccount='tester@example.invalid';")
        p.goto('http://127.0.0.1:'+str(srv.server_port))
        p.set_default_timeout(4000)
        if not preset:p.fill('#username','tester@example.invalid')
        else:expect(p.locator('#username')).to_have_value('admin')
        p.fill('#pass','wrong')
        p.click('#login .primary')
        expect(p.locator('#notice')).to_have_text('Rejected')
        expect(p.locator('#studio')).to_be_hidden()
        for _ in range(2):
            p.fill('#pass','fixture')
            p.click('#login .primary')
            expect(p.locator('#studio')).to_be_visible()
            p.click('#logout')
            expect(p.locator('#login')).to_be_visible()
            expect(p.locator('#username')).to_have_value('admin')
            expect(p.locator('#pass')).to_have_value('')
        if not preset:
            p.click('#forget')
            expect(p.locator('#username')).to_have_value('')
    print('PASS login mock, alias, rejection, logout and forget')
