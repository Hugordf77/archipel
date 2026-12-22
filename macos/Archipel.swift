// Archipel sur macOS : le jeu web construit (dist/, copié dans Contents/Resources/www par macos/construire.sh) dans une
// fenêtre WKWebView. Les fichiers sont servis depuis l'appli sous une adresse fixe (archipel://jeu/), sans réseau : modules
// JavaScript, Workers, sons et polices s'y chargent comme sur le serveur, et la sauvegarde (IndexedDB) reste attachée à
// cette adresse d'une version à l'autre. Même principe que la coque Android (android/).
import Cocoa
import WebKit

let ADRESSE = "archipel://jeu/index.html"
let CIEL = NSColor(srgbRed: 0xCF / 255, green: 0xE9 / 255, blue: 0xEA / 255, alpha: 1)

/// Lit les fichiers du jeu dans l'appli ; réponses partielles (Range) comprises, les sons en demandent.
final class Fichiers: NSObject, WKURLSchemeHandler {
    let racine = Bundle.main.resourceURL!.appendingPathComponent("www").standardizedFileURL
    let types = [
        "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "mjs": "text/javascript; charset=utf-8",
        "css": "text/css; charset=utf-8", "json": "application/json; charset=utf-8", "svg": "image/svg+xml", "png": "image/png",
        "jpg": "image/jpeg", "jpeg": "image/jpeg", "webp": "image/webp", "woff": "font/woff", "woff2": "font/woff2",
        "mp3": "audio/mpeg", "m4a": "audio/mp4", "ogg": "audio/ogg", "wav": "audio/wav", "wasm": "application/wasm",
        "glb": "model/gltf-binary",
    ]

    func webView(_ vue: WKWebView, start tache: WKURLSchemeTask) {
        guard let url = tache.request.url else { return }
        let chemin = url.path.isEmpty || url.path == "/" ? "/index.html" : url.path
        let fichier = racine.appendingPathComponent(chemin).standardizedFileURL
        guard fichier.path.hasPrefix(racine.path + "/"), let tout = try? Data(contentsOf: fichier, options: .mappedIfSafe) else {
            repondre(tache, url, 404, Data(), ["Content-Type": "text/plain"])
            return
        }
        var entetes = ["Content-Type": types[fichier.pathExtension.lowercased()] ?? "application/octet-stream",
                       "Accept-Ranges": "bytes", "Cache-Control": "no-cache"]
        if let plage = tache.request.value(forHTTPHeaderField: "Range"), plage.hasPrefix("bytes="), !tout.isEmpty {
            let bornes = plage.dropFirst(6).split(separator: "-", omittingEmptySubsequences: false)
            let debut = min(max(Int(bornes.first ?? "") ?? 0, 0), tout.count - 1)
            let fin = min(max(bornes.count > 1 ? Int(bornes[1]) ?? tout.count - 1 : tout.count - 1, debut), tout.count - 1)
            entetes["Content-Range"] = "bytes \(debut)-\(fin)/\(tout.count)"
            repondre(tache, url, 206, tout.subdata(in: debut..<(fin + 1)), entetes)
        } else {
            repondre(tache, url, 200, tout, entetes)
        }
    }

    // réponse donnée d'un bloc dans `start` : rien à interrompre
    func webView(_ vue: WKWebView, stop tache: WKURLSchemeTask) {}

    private func repondre(_ tache: WKURLSchemeTask, _ url: URL, _ code: Int, _ corps: Data, _ entetes: [String: String]) {
        var e = entetes
        e["Content-Length"] = String(corps.count)
        tache.didReceive(HTTPURLResponse(url: url, statusCode: code, httpVersion: "HTTP/1.1", headerFields: e)!)
        tache.didReceive(corps)
        tache.didFinish()
    }
}

final class Appli: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate {
    var fenetre: NSWindow!
    var web: WKWebView!
    var veille: NSObjectProtocol?

    func applicationDidFinishLaunching(_ n: Notification) {
        menus()
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(Fichiers(), forURLScheme: "archipel")
        c.mediaTypesRequiringUserActionForPlayback = []
        c.preferences.isElementFullscreenEnabled = true

        if ProcessInfo.processInfo.environment["ARCHIPEL_ESSAI"] != nil {
            c.userContentController.addUserScript(WKUserScript(source: """
            window.__erreurs = []; const noter = (m) => window.__erreurs.push(String(m).slice(0, 400));
            addEventListener('error', (e) => noter(e.message || (e.target && e.target.src) || 'erreur'), true);
            addEventListener('unhandledrejection', (e) => noter(e.reason && (e.reason.stack || e.reason)));
            window.__journal = []; const dire = (m) => window.__journal.length < 60 && window.__journal.push(Math.round(performance.now()) + ' ' + String(m).slice(0, 300));
            const cw = console.warn; console.warn = (...a) => { dire(a.join(' ')); cw(...a); };
            const W = window.Worker; window.Worker = class extends W { constructor(u, o) { super(u, o); dire('worker créé ' + u); let k = 0;
              this.addEventListener('message', (e) => { if (k++ < 25) dire('worker → ' + e.data?.type + ' ' + (e.data?.message || e.data?.id || '')); });
              this.addEventListener('error', (e) => dire('worker en erreur ' + e.message + ' ' + e.filename + ':' + e.lineno)); }
              postMessage(...a) { if (k2++ < 10) dire('→ worker ' + (a[0]?.type || '')); return super.postMessage(...a); } }; let k2 = 0;
            const ce = console.error; console.error = (...a) => { noter(a.join(' ')); ce(...a); };
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }

        let ecran = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        let taille = NSRect(x: 0, y: 0, width: min(1440, ecran.width * 0.9), height: min(900, ecran.height * 0.9))
        fenetre = NSWindow(contentRect: taille, styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        fenetre.title = "Archipel"
        fenetre.backgroundColor = CIEL
        fenetre.minSize = NSSize(width: 800, height: 500)
        fenetre.collectionBehavior = [.fullScreenPrimary]
        fenetre.isReleasedWhenClosed = false
        fenetre.delegate = self
        fenetre.center()
        if ProcessInfo.processInfo.environment["ARCHIPEL_ESSAI"] == nil { fenetre.setFrameAutosaveName("Archipel") }

        web = WKWebView(frame: taille, configuration: c)
        web.underPageBackgroundColor = CIEL
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsMagnification = false
        if #available(macOS 13.3, *) { web.isInspectable = true } // clic droit, Inspecter l'élément : prototype
        fenetre.contentView = web
        fenetre.makeKeyAndOrderFront(nil)
        fenetre.makeFirstResponder(web)
        if ProcessInfo.processInfo.environment["ARCHIPEL_ESSAI"] == nil { NSApp.activate(ignoringOtherApps: true) }
        // l'écran ne s'éteint pas pendant qu'on joue à la manette
        veille = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleDisplaySleepDisabled], reason: "Partie en cours")
        let essaiVers = ProcessInfo.processInfo.environment["ARCHIPEL_ESSAI"]
        web.load(URLRequest(url: URL(string: essaiVers == nil ? ADRESSE : ADRESSE + "?titre=0")!)) // essai : sans l'écran-titre
        if let sortie = essaiVers { essai(sortie) }
    }

    // contrôle après construction (macos/essai.sh) : 40 s après le lancement, écrit l'image de la fenêtre et l'état du jeu, puis quitte
    private func essai(_ sortie: String) {
        // petite, dans un coin, sans prendre le clavier ; devant les autres : WebKit met en pause une fenêtre cachée
        fenetre.level = .floating
        fenetre.setFrame(NSRect(x: 20, y: 20, width: 800, height: 500), display: true)
        let etat = """
        const c = document.querySelector('canvas'); let n = 0; const t0 = performance.now();
        await new Promise((r) => { const f = () => { n++; performance.now() - t0 < 3000 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); });
        const bases = indexedDB.databases ? (await indexedDB.databases()).map((b) => b.name) : [];
        return JSON.stringify({ erreurs: window.__erreurs, texte: document.body.innerText.slice(0, 300), canvas: c && [c.width, c.height],
          imagesParSeconde: Math.round(n / 3), bases, charge: document.getElementById('loading')?.hidden, journal: window.__journal,
          fichiers: performance.getEntriesByType('resource').map((r) => r.name.split('/').pop() + ' ' + Math.round(r.startTime) + '+' + Math.round(r.duration)), agent: navigator.userAgent });
        """
        DispatchQueue.main.asyncAfter(deadline: .now() + 40) { [self] in
            web.callAsyncJavaScript(etat, arguments: [:], in: nil, in: .page) { r in
                let texte: String
                switch r { case .success(let v): texte = "\(v)"; case .failure(let e): texte = "ÉCHEC \(e)" }
                try? texte.write(toFile: sortie + ".json", atomically: true, encoding: .utf8)
                self.web.takeSnapshot(with: nil) { image, _ in
                    if let t = image?.tiffRepresentation, let b = NSBitmapImageRep(data: t) {
                        try? b.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: sortie + ".png"))
                    }
                    NSApp.terminate(nil)
                }
            }
        }
    }

    // le jeu ne quitte jamais ses propres fichiers
    func webView(_ vue: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let s = a.request.url?.scheme
        decisionHandler(s == "archipel" || s == "blob" || s == "about" ? .allow : .cancel)
    }

    // page tuée par le système (mémoire) : on la recharge, la partie reprend à la dernière sauvegarde
    func webViewWebContentProcessDidTerminate(_ vue: WKWebView) { vue.reload() }

    func webView(_ vue: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = NSAlert()
        a.messageText = m
        a.runModal()
        completionHandler()
    }

    func webView(_ vue: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = NSAlert()
        a.messageText = m
        a.addButton(withTitle: "OK")
        a.addButton(withTitle: "Annuler")
        completionHandler(a.runModal() == .alertFirstButtonReturn)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ a: NSApplication) -> Bool { true }

    // avant de quitter : même signal qu'un onglet fermé (`pagehide`), le jeu sauvegarde ; une demi-seconde pour l'écrire
    func applicationShouldTerminate(_ a: NSApplication) -> NSApplication.TerminateReply {
        guard web != nil else { return .terminateNow }
        web.evaluateJavaScript("window.dispatchEvent(new Event('pagehide'))") { _, _ in }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { a.reply(toApplicationShouldTerminate: true) }
        return .terminateLater
    }

    private func menus() {
        let barre = NSMenu()
        func menu(_ titre: String, _ lignes: [(String, Selector?, String)]) {
            let m = NSMenu(title: titre)
            for (nom, action, touche) in lignes {
                m.addItem(nom == "-" ? .separator() : NSMenuItem(title: nom, action: action, keyEquivalent: touche))
            }
            let i = NSMenuItem()
            i.submenu = m
            barre.addItem(i)
        }
        menu("Archipel", [
            ("À propos d'Archipel", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), ""),
            ("-", nil, ""),
            ("Masquer Archipel", #selector(NSApplication.hide(_:)), "h"),
            ("Quitter Archipel", #selector(NSApplication.terminate(_:)), "q"),
        ])
        menu("Édition", [
            ("Couper", #selector(NSText.cut(_:)), "x"),
            ("Copier", #selector(NSText.copy(_:)), "c"),
            ("Coller", #selector(NSText.paste(_:)), "v"),
        ])
        menu("Présentation", [("Plein écran", #selector(NSWindow.toggleFullScreen(_:)), "f")])
        barre.items.last?.submenu?.items.first?.keyEquivalentModifierMask = [.command, .control]
        NSApp.mainMenu = barre
    }
}

let app = NSApplication.shared
let appli = Appli()
app.delegate = appli
app.setActivationPolicy(.regular)
app.run()
