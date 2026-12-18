/*
 * Screensaver Studio — macOS screensaver host (.saver bundle executable)
 *
 * One prebuilt universal binary (arm64 + x86_64) serves every download. The website
 * builds the bundle around it:
 *
 *   <Name>.saver/Contents/Info.plist                    unique NSPrincipalClass + bundle id
 *   <Name>.saver/Contents/MacOS/ScreensaverStudio       this binary
 *   <Name>.saver/Contents/Resources/screensaver.html    the customised page
 *
 * Written in plain C against the Objective-C runtime so it builds without the macOS
 * SDK. When macOS loads the bundle, the constructor below registers a ScreenSaverView
 * subclass named after this bundle's NSPrincipalClass (unique per download, so several
 * Screensaver Studio savers can be installed side by side). The view hosts a WKWebView
 * that plays the page.
 */
#include <stddef.h>
#include <stdint.h>

typedef void *id;
typedef void *SEL;
typedef void *Class;
typedef void (*IMP)(void);
typedef signed char BOOL_;
typedef struct { double x, y; } Point_;
typedef struct { double w, h; } Size_;
typedef struct { Point_ origin; Size_ size; } Rect_;
struct objc_super { id receiver; Class super_class; };
typedef struct { const char *dli_fname; void *dli_fbase; const char *dli_sname; void *dli_saddr; } Dl_info;

extern id objc_getClass(const char *name);
extern SEL sel_registerName(const char *name);
extern Class objc_allocateClassPair(Class superclass, const char *name, size_t extra);
extern void objc_registerClassPair(Class cls);
extern BOOL_ class_addMethod(Class cls, SEL name, IMP imp, const char *types);
extern void objc_msgSend(void);
extern void objc_msgSendSuper(void);
extern void *dlopen(const char *path, int mode);
extern int dladdr(const void *addr, Dl_info *info);

static char g_contents[2048];   /* .../Name.saver/Contents */
static char g_html[2200];
static char g_plist[2200];

/* ---------- tiny helpers ---------- */
static SEL S(const char *n) { return sel_registerName(n); }
static id C(const char *n) { return objc_getClass(n); }
static id send0(id o, const char *sel) { return ((id (*)(id, SEL))objc_msgSend)(o, S(sel)); }
static id send1(id o, const char *sel, id a) { return ((id (*)(id, SEL, id))objc_msgSend)(o, S(sel), a); }
static id nsstr(const char *s) { return ((id (*)(id, SEL, const char *))objc_msgSend)(C("NSString"), S("stringWithUTF8String:"), s); }

static size_t slen(const char *s) { size_t n = 0; while (s[n]) n++; return n; }
static void join(char *out, size_t cap, const char *a, const char *b)
{
    size_t i = 0, j = 0;
    while (a[j] && i + 1 < cap) out[i++] = a[j++];
    j = 0;
    while (b[j] && i + 1 < cap) out[i++] = b[j++];
    out[i] = 0;
}

/* ---------- the view ---------- */
static id initView(id self, SEL cmd, Rect_ frame, BOOL_ isPreview)
{
    struct objc_super sup;
    id config, web, html;
    Rect_ inner;

    sup.receiver = self;
    sup.super_class = C("ScreenSaverView");
    self = ((id (*)(struct objc_super *, SEL, Rect_, BOOL_))objc_msgSendSuper)(&sup, cmd, frame, isPreview);
    if (!self) return 0;

    config = send0(send0(C("WKWebViewConfiguration"), "alloc"), "init");
    inner.origin.x = 0; inner.origin.y = 0; inner.size = frame.size;
    web = ((id (*)(id, SEL, Rect_, id))objc_msgSend)(send0(C("WKWebView"), "alloc"), S("initWithFrame:configuration:"), inner, config);
    if (!web) return self;
    /* NSViewWidthSizable | NSViewHeightSizable */
    ((void (*)(id, SEL, unsigned long))objc_msgSend)(web, S("setAutoresizingMask:"), 2 | 16);
    /* black instead of a white flash while the page loads */
    ((void (*)(id, SEL, id, id))objc_msgSend)(web, S("setValue:forKey:"),
        ((id (*)(id, SEL, BOOL_))objc_msgSend)(C("NSNumber"), S("numberWithBool:"), 0), nsstr("drawsBackground"));
    send1(self, "addSubview:", web);

    html = ((id (*)(id, SEL, id, unsigned long, void *))objc_msgSend)(C("NSString"),
        S("stringWithContentsOfFile:encoding:error:"), nsstr(g_html), 4 /* UTF-8 */, 0);
    if (!html) html = nsstr("<body style='background:#000;color:#999;font:16px sans-serif;display:grid;place-items:center;height:90vh'>"
                            "This screensaver is missing its page. Download it again from Screensaver Studio.</body>");
    ((id (*)(id, SEL, id, id))objc_msgSend)(web, S("loadHTMLString:baseURL:"), html, 0);
    return self;
}

static BOOL_ returnNo(id self, SEL cmd) { (void)self; (void)cmd; return 0; }
static BOOL_ returnYes(id self, SEL cmd) { (void)self; (void)cmd; return 1; }

/* ---------- registration when the bundle loads ---------- */
__attribute__((constructor)) static void registerSaver(void)
{
    Dl_info info;
    char path[2048];
    size_t n, cut = 0, slashes = 0;
    const char *className = "ScreensaverStudioView";
    id dict, name;
    Class cls;

    dlopen("/System/Library/Frameworks/ScreenSaver.framework/ScreenSaver", 1);
    dlopen("/System/Library/Frameworks/WebKit.framework/WebKit", 1);
    if (!C("ScreenSaverView") || !C("NSDictionary")) return;

    /* .../Name.saver/Contents/MacOS/ScreensaverStudio  ->  .../Name.saver/Contents */
    if (!dladdr((const void *)&registerSaver, &info) || !info.dli_fname) return;
    n = slen(info.dli_fname);
    if (n >= sizeof(path)) return;
    join(path, sizeof(path), info.dli_fname, "");
    while (n > 0) { n--; if (path[n] == '/' && ++slashes == 2) { cut = n; break; } }
    if (!cut) return;
    path[cut] = 0;
    join(g_contents, sizeof(g_contents), path, "");
    join(g_html, sizeof(g_html), g_contents, "/Resources/screensaver.html");
    join(g_plist, sizeof(g_plist), g_contents, "/Info.plist");

    dict = send1(C("NSDictionary"), "dictionaryWithContentsOfFile:", nsstr(g_plist));
    name = dict ? send1(dict, "objectForKey:", nsstr("NSPrincipalClass")) : 0;
    if (name) className = (const char *)send0(name, "UTF8String");
    if (C(className)) return; /* already registered */

    cls = objc_allocateClassPair(C("ScreenSaverView"), className, 0);
    if (!cls) return;
    class_addMethod(cls, S("initWithFrame:isPreview:"), (IMP)initView, "@@:{CGRect={CGPoint=dd}{CGSize=dd}}c");
    class_addMethod(cls, S("hasConfigureSheet"), (IMP)returnNo, "c@:");
    class_addMethod(cls, S("isOpaque"), (IMP)returnYes, "c@:");
    objc_registerClassPair(cls);
}
