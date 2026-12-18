/*
 * Screensaver Studio — Windows screensaver host (.scr)
 *
 * The website appends a payload to a copy of this executable:
 *
 *   [html bytes][title bytes (UTF-8)][u32 htmlLen][u32 titleLen]["SSSTUDIO"]
 *
 * Windows starts a screensaver as:
 *   foo.scr /s          run full screen
 *   foo.scr /p <hwnd>   draw the small preview in Screen Saver Settings
 *   foo.scr /c, (none)  show settings
 *
 * In /s mode the host writes the embedded page to %LOCALAPPDATA%\ScreensaverStudio,
 * opens it in Microsoft Edge (or Chrome) kiosk mode inside a job object, blacks out
 * every other monitor, and closes everything as soon as the user touches the mouse
 * or keyboard.
 */
#ifndef UNICODE
#define UNICODE
#endif
#ifndef _UNICODE
#define _UNICODE
#endif
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shlobj.h>
#include <wchar.h>

static const char MAGIC[8] = { 'S', 'S', 'S', 'T', 'U', 'D', 'I', 'O' };

static char *g_html = NULL;
static DWORD g_htmlLen = 0;
static WCHAR g_title[256] = L"Screensaver Studio";

static HANDLE g_job = NULL;
static DWORD g_startTick = 0, g_startInput = 0;
static POINT g_startCursor;
static BOOL g_launched = FALSE;
static WCHAR g_message[512] = L"";

/* ---------- payload ---------- */
static BOOL ReadPayload(void)
{
    WCHAR path[MAX_PATH];
    HANDLE f;
    LARGE_INTEGER size, pos;
    unsigned char footer[16];
    DWORD got, htmlLen, titleLen;
    char *title;

    if (!GetModuleFileNameW(NULL, path, MAX_PATH)) return FALSE;
    f = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL);
    if (f == INVALID_HANDLE_VALUE) return FALSE;
    if (!GetFileSizeEx(f, &size) || size.QuadPart < 16) goto fail;

    pos.QuadPart = size.QuadPart - 16;
    SetFilePointerEx(f, pos, NULL, FILE_BEGIN);
    if (!ReadFile(f, footer, 16, &got, NULL) || got != 16) goto fail;
    if (memcmp(footer + 8, MAGIC, 8) != 0) goto fail;
    htmlLen = footer[0] | (footer[1] << 8) | (footer[2] << 16) | ((DWORD)footer[3] << 24);
    titleLen = footer[4] | (footer[5] << 8) | (footer[6] << 16) | ((DWORD)footer[7] << 24);
    if ((LONGLONG)htmlLen + titleLen + 16 > size.QuadPart || htmlLen == 0 || titleLen > 4096) goto fail;

    pos.QuadPart = size.QuadPart - 16 - titleLen - htmlLen;
    SetFilePointerEx(f, pos, NULL, FILE_BEGIN);
    g_html = (char *)HeapAlloc(GetProcessHeap(), 0, htmlLen);
    title = (char *)HeapAlloc(GetProcessHeap(), 0, titleLen + 1);
    if (!g_html || !title) goto fail;
    if (!ReadFile(f, g_html, htmlLen, &got, NULL) || got != htmlLen) goto fail;
    if (titleLen && (!ReadFile(f, title, titleLen, &got, NULL) || got != titleLen)) goto fail;
    title[titleLen] = 0;
    g_htmlLen = htmlLen;
    if (titleLen) MultiByteToWideChar(CP_UTF8, 0, title, -1, g_title, 255);
    CloseHandle(f);
    return TRUE;
fail:
    CloseHandle(f);
    return FALSE;
}

/* ---------- browser ---------- */
static BOOL FileExists(const WCHAR *p)
{
    DWORD a = GetFileAttributesW(p);
    return a != INVALID_FILE_ATTRIBUTES && !(a & FILE_ATTRIBUTE_DIRECTORY);
}

static BOOL AppPath(HKEY root, const WCHAR *exe, WCHAR *out, DWORD cch)
{
    WCHAR key[260] = L"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\";
    DWORD bytes = cch * sizeof(WCHAR);
    wcscat(key, exe);
    if (RegGetValueW(root, key, NULL, RRF_RT_REG_SZ, NULL, out, &bytes) == ERROR_SUCCESS && FileExists(out)) return TRUE;
    return FALSE;
}

static BOOL FindBrowser(WCHAR *out, DWORD cch, BOOL *isEdge)
{
    static const int folders[] = { CSIDL_PROGRAM_FILESX86, CSIDL_PROGRAM_FILES, CSIDL_LOCAL_APPDATA };
    WCHAR base[MAX_PATH];
    int i;

    *isEdge = TRUE;
    if (AppPath(HKEY_LOCAL_MACHINE, L"msedge.exe", out, cch) || AppPath(HKEY_CURRENT_USER, L"msedge.exe", out, cch)) return TRUE;
    for (i = 0; i < 3; i++) {
        if (SHGetFolderPathW(NULL, folders[i], NULL, 0, base) != S_OK) continue;
        wsprintfW(out, L"%s\\Microsoft\\Edge\\Application\\msedge.exe", base);
        if (FileExists(out)) return TRUE;
    }
    *isEdge = FALSE;
    if (AppPath(HKEY_LOCAL_MACHINE, L"chrome.exe", out, cch) || AppPath(HKEY_CURRENT_USER, L"chrome.exe", out, cch)) return TRUE;
    return FALSE;
}

/* file:///C:/Users/x/...  with characters that break URLs escaped */
static void PathToUrl(const WCHAR *path, WCHAR *out)
{
    const WCHAR *p;
    WCHAR *o;
    char utf8[4 * MAX_PATH];
    unsigned char *c;
    wcscpy(out, L"file:///");
    o = out + wcslen(out);
    WideCharToMultiByte(CP_UTF8, 0, path, -1, utf8, sizeof(utf8), NULL, NULL);
    for (c = (unsigned char *)utf8; *c; c++) {
        if (*c == '\\') *o++ = L'/';
        else if ((*c >= 'a' && *c <= 'z') || (*c >= 'A' && *c <= 'Z') || (*c >= '0' && *c <= '9') ||
                 *c == '/' || *c == ':' || *c == '.' || *c == '-' || *c == '_' || *c == '~') *o++ = *c;
        else { wsprintfW(o, L"%%%02X", *c); o += 3; }
    }
    *o = 0;
    (void)p;
}

static BOOL LaunchSaver(void)
{
    WCHAR dir[MAX_PATH], htmlPath[MAX_PATH], profile[MAX_PATH], browser[MAX_PATH], url[4 * MAX_PATH * 3];
    WCHAR *cmd;
    HANDLE f;
    DWORD wrote;
    BOOL isEdge;
    STARTUPINFOW si;
    PROCESS_INFORMATION pi;
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION lim;

    if (SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, 0, dir) != S_OK) return FALSE;
    wcscat(dir, L"\\ScreensaverStudio");
    CreateDirectoryW(dir, NULL);
    wsprintfW(htmlPath, L"%s\\current-screensaver.html", dir);
    wsprintfW(profile, L"%s\\browser-profile", dir);

    f = CreateFileW(htmlPath, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    if (f == INVALID_HANDLE_VALUE) { wcscpy(g_message, L"Could not write the screensaver page to your AppData folder."); return FALSE; }
    WriteFile(f, g_html, g_htmlLen, &wrote, NULL);
    CloseHandle(f);

    if (!FindBrowser(browser, MAX_PATH, &isEdge)) {
        wcscpy(g_message, L"This screensaver needs Microsoft Edge or Google Chrome, and neither was found.");
        return FALSE;
    }
    PathToUrl(htmlPath, url);
    wcscat(url, L"#screensaver");

    cmd = (WCHAR *)HeapAlloc(GetProcessHeap(), 0, 8192 * sizeof(WCHAR));
    wsprintfW(cmd,
        L"\"%s\" --kiosk \"%s\"%s --no-first-run --no-default-browser-check --disable-session-crashed-bubble "
        L"--disable-features=Translate --user-data-dir=\"%s\"",
        browser, url, isEdge ? L" --edge-kiosk-type=fullscreen" : L"", profile);

    g_job = CreateJobObjectW(NULL, NULL);
    ZeroMemory(&lim, sizeof(lim));
    lim.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    SetInformationJobObject(g_job, JobObjectExtendedLimitInformation, &lim, sizeof(lim));

    ZeroMemory(&si, sizeof(si));
    si.cb = sizeof(si);
    AllowSetForegroundWindow(ASFW_ANY);
    if (!CreateProcessW(browser, cmd, NULL, NULL, FALSE, CREATE_SUSPENDED, NULL, NULL, &si, &pi)) {
        wcscpy(g_message, L"Could not start the browser that plays this screensaver.");
        return FALSE;
    }
    AssignProcessToJobObject(g_job, pi.hProcess);
    ResumeThread(pi.hThread);
    CloseHandle(pi.hThread);
    CloseHandle(pi.hProcess);
    return TRUE;
}

static DWORD JobProcesses(void)
{
    JOBOBJECT_BASIC_ACCOUNTING_INFORMATION info;
    if (!g_job || !QueryInformationJobObject(g_job, JobObjectBasicAccountingInformation, &info, sizeof(info), NULL)) return 0;
    return info.ActiveProcesses;
}

/* ---------- full-screen backdrop (black on every monitor) ---------- */
static LRESULT CALLBACK BackdropProc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    switch (m) {
    case WM_SETCURSOR:
        SetCursor(NULL);
        return TRUE;
    case WM_PAINT: {
        PAINTSTRUCT ps;
        HDC dc = BeginPaint(w, &ps);
        RECT r;
        GetClientRect(w, &r);
        FillRect(dc, &r, (HBRUSH)GetStockObject(BLACK_BRUSH));
        if (g_message[0]) {
            HMONITOR mon = MonitorFromPoint(g_startCursor, MONITOR_DEFAULTTOPRIMARY);
            MONITORINFO mi;
            mi.cbSize = sizeof(mi);
            GetMonitorInfoW(mon, &mi);
            OffsetRect(&mi.rcMonitor, -GetSystemMetrics(SM_XVIRTUALSCREEN), -GetSystemMetrics(SM_YVIRTUALSCREEN));
            SetBkMode(dc, TRANSPARENT);
            SetTextColor(dc, RGB(200, 200, 200));
            DrawTextW(dc, g_message, -1, &mi.rcMonitor, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
        }
        EndPaint(w, &ps);
        return 0;
    }
    case WM_TIMER: {
        LASTINPUTINFO li;
        POINT pt;
        BOOL quit = FALSE;
        li.cbSize = sizeof(li);
        GetLastInputInfo(&li);
        GetCursorPos(&pt);
        if (GetTickCount() - g_startTick > 1200) {
            int dx = pt.x - g_startCursor.x, dy = pt.y - g_startCursor.y;
            if (dx * dx + dy * dy > 16) quit = TRUE;           /* mouse moved more than a few pixels */
            else if (li.dwTime != g_startInput) {               /* key or click: ignore tiny mouse jitter */
                int k;
                for (k = 1; k < 256 && !quit; k++) if (GetAsyncKeyState(k) & 0x8000) quit = TRUE;
                g_startInput = li.dwTime;
            }
        } else {
            g_startCursor = pt;
            g_startInput = li.dwTime;
        }
        if (g_launched && GetTickCount() - g_startTick > 8000 && JobProcesses() == 0) quit = TRUE; /* browser closed */
        if (quit) DestroyWindow(w);
        return 0;
    }
    case WM_DESTROY:
        if (g_job) { TerminateJobObject(g_job, 0); CloseHandle(g_job); g_job = NULL; }
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProcW(w, m, wp, lp);
}

static int RunSaver(HINSTANCE inst)
{
    WNDCLASSW wc;
    HWND w;
    MSG msg;
    HANDLE once;

    /* Windows can start a screensaver twice; only run one copy. */
    once = CreateMutexW(NULL, TRUE, L"ScreensaverStudioHostRunning");
    if (GetLastError() == ERROR_ALREADY_EXISTS) return 0;

    ZeroMemory(&wc, sizeof(wc));
    wc.lpfnWndProc = BackdropProc;
    wc.hInstance = inst;
    wc.hbrBackground = (HBRUSH)GetStockObject(BLACK_BRUSH);
    wc.lpszClassName = L"ScreensaverStudioBackdrop";
    RegisterClassW(&wc);
    w = CreateWindowExW(WS_EX_TOOLWINDOW, wc.lpszClassName, g_title, WS_POPUP,
        GetSystemMetrics(SM_XVIRTUALSCREEN), GetSystemMetrics(SM_YVIRTUALSCREEN),
        GetSystemMetrics(SM_CXVIRTUALSCREEN), GetSystemMetrics(SM_CYVIRTUALSCREEN), NULL, NULL, inst, NULL);
    ShowWindow(w, SW_SHOW);
    UpdateWindow(w);

    g_startTick = GetTickCount();
    GetCursorPos(&g_startCursor);
    if (g_html) g_launched = LaunchSaver();
    else wcscpy(g_message, L"This screensaver file is damaged. Download it again from Screensaver Studio.");
    InvalidateRect(w, NULL, TRUE);
    SetTimer(w, 1, 100, NULL);

    while (GetMessageW(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageW(&msg); }
    if (once) CloseHandle(once);
    return 0;
}

/* ---------- small preview in Screen Saver Settings ---------- */
static LRESULT CALLBACK PreviewProc(HWND w, UINT m, WPARAM wp, LPARAM lp)
{
    if (m == WM_PAINT) {
        PAINTSTRUCT ps;
        HDC dc = BeginPaint(w, &ps);
        RECT r;
        HFONT font, old;
        GetClientRect(w, &r);
        FillRect(dc, &r, (HBRUSH)GetStockObject(BLACK_BRUSH));
        font = CreateFontW(-(r.bottom / 9 + 4), 0, 0, 0, FW_BOLD, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, 0, L"Segoe UI");
        old = (HFONT)SelectObject(dc, font);
        SetBkMode(dc, TRANSPARENT);
        SetTextColor(dc, RGB(60, 255, 122));
        InflateRect(&r, -6, -6);
        DrawTextW(dc, g_title, -1, &r, DT_CENTER | DT_VCENTER | DT_WORDBREAK | DT_END_ELLIPSIS);
        SelectObject(dc, old);
        DeleteObject(font);
        EndPaint(w, &ps);
        return 0;
    }
    if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
    return DefWindowProcW(w, m, wp, lp);
}

static int RunPreview(HINSTANCE inst, HWND parent)
{
    WNDCLASSW wc;
    RECT r;
    MSG msg;
    if (!IsWindow(parent)) return 0;
    ZeroMemory(&wc, sizeof(wc));
    wc.lpfnWndProc = PreviewProc;
    wc.hInstance = inst;
    wc.lpszClassName = L"ScreensaverStudioPreview";
    RegisterClassW(&wc);
    GetClientRect(parent, &r);
    CreateWindowExW(0, wc.lpszClassName, L"", WS_CHILD | WS_VISIBLE, 0, 0, r.right, r.bottom, parent, NULL, inst, NULL);
    while (GetMessageW(&msg, NULL, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageW(&msg); }
    return 0;
}

/* ---------- entry ---------- */
int WINAPI wWinMain(HINSTANCE inst, HINSTANCE prev, LPWSTR args, int show)
{
    WCHAR mode = 0;
    WCHAR *a = args;
    (void)prev; (void)show;

    SetProcessDPIAware();
    ReadPayload();

    while (*a == L' ' || *a == L'\t') a++;
    if (*a == L'/' || *a == L'-') { mode = towlower(a[1]); a += 2; }

    if (mode == L's') return RunSaver(inst);
    if (mode == L'p') {
        while (*a == L':' || *a == L' ') a++;
        return RunPreview(inst, (HWND)(ULONG_PTR)_wcstoui64(a, NULL, 10));
    }
    {
        WCHAR text[1024];
        wsprintfW(text,
            L"%s\n\nThis screensaver was made with Screensaver Studio.\n\n"
            L"Its name, colours and shapes are built into this file. To change them, customise it on the "
            L"Screensaver Studio website again and download a new copy.\n\n"
            L"It plays using Microsoft Edge (included with Windows 10 and 11).",
            g_title);
        MessageBoxW(NULL, text, g_title, MB_OK | MB_ICONINFORMATION);
    }
    return 0;
}
