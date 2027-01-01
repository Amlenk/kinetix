package app.kinetix.training;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/** Shows the built site from the app's own files, and lends it the few things a page cannot do alone. */
public class MainActivity extends Activity {
    /** Reserved by Google for in-app content. It never leaves the phone. Changing it would orphan everyone's saved data. */
    private static final String HOST = "appassets.androidplatform.net";
    /** The only outside addresses the page may reach. They get the words typed into the brand search and nothing else. */
    private static final Set<String> FOOD_HOSTS = new HashSet<>(Arrays.asList("world.openfoodfacts.org", "search.openfoodfacts.org"));
    private static final String HOME = "https://" + HOST + "/index.html";
    /** The styles need features that arrived in Chromium 111. */
    private static final int OLDEST_WEBVIEW = 111;
    private static final int SAVE = 1;
    private static final int OPEN = 2;
    private static final int CAMERA = 3;
    private static final String PENDING = "pendingBackup";

    private FrameLayout root;
    private WebView web;
    private String pendingBackup;
    private ValueCallback<Uri[]> pendingFile;
    private PermissionRequest pendingCamera;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) pendingBackup = state.getString(PENDING);

        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.canvas));
        setContentView(root);
        fitAroundSystemBars();

        if (webViewVersion() < OLDEST_WEBVIEW) {
            showUpdateNotice();
            return;
        }
        openPage();
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
    }

    /** Pads the page clear of the status bar, camera cutout, gesture strip and keyboard. */
    private void fitAroundSystemBars() {
        if (Build.VERSION.SDK_INT < 30) return; // Older versions already do this.
        getWindow().setDecorFitsSystemWindows(false);
        getWindow().setNavigationBarContrastEnforced(false);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            android.graphics.Insets edge = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            view.setPadding(edge.left, edge.top, edge.right, edge.bottom);
            return WindowInsets.CONSUMED;
        });
    }

    private void openPage() {
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.canvas));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false); // The rest chime plays when the timer ends, not on a tap.
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        web.addJavascriptInterface(new Bridge(), "KinetixAndroid");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.loadUrl(HOME);
    }

    private static int webViewVersion() {
        PackageInfo info = WebView.getCurrentWebViewPackage();
        if (info == null || info.versionName == null) return 0;
        try {
            return Integer.parseInt(info.versionName.split("\\.")[0]);
        } catch (NumberFormatException e) {
            return OLDEST_WEBVIEW; // An unusual version name is no reason to lock anyone out.
        }
    }

    private void showUpdateNotice() {
        int gap = Math.round(24 * getResources().getDisplayMetrics().density);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_VERTICAL);
        box.setPadding(gap, gap, gap, gap);
        TextView title = new TextView(this);
        title.setText(R.string.webview_title);
        title.setTextSize(28);
        TextView text = new TextView(this);
        text.setText(R.string.webview_text);
        text.setTextSize(16);
        text.setPadding(0, gap / 2, 0, gap);
        Button open = new Button(this);
        open.setText(R.string.webview_open);
        open.setOnClickListener(v -> {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.webview")));
            } catch (ActivityNotFoundException e) {
                open.setVisibility(View.GONE);
            }
        });
        box.addView(title);
        box.addView(text);
        box.addView(open);
        root.addView(box);
    }

    /** Lets the page close whatever is open first. With nothing left to close, leaves the app running in the background. */
    private void goBack() {
        if (web == null) {
            finish();
            return;
        }
        web.evaluateJavascript("window.kinetixBack ? window.kinetixBack() : false", used -> {
            if (!"true".equals(used)) moveTaskToBack(true);
        });
    }

    /** Android 12 and older. Newer versions use the callback registered in onCreate. */
    @Override
    @SuppressLint("GestureBackNavigation")
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        goBack();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putString(PENDING, pendingBackup);
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == OPEN && pendingFile != null) {
            pendingFile.onReceiveValue(uri == null ? null : new Uri[]{uri});
            pendingFile = null;
        } else if (request == SAVE) {
            if (uri != null && pendingBackup != null) write(uri, pendingBackup);
            pendingBackup = null;
        }
    }

    /** The answer to Android's own camera question, passed on to the page. */
    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (request != CAMERA || pendingCamera == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) pendingCamera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else pendingCamera.deny();
        pendingCamera = null;
    }

    private void write(Uri uri, String text) {
        // "wt" empties the file first, in case someone picks an existing, longer one.
        try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) throw new IOException("No stream");
            out.write(text.getBytes(StandardCharsets.UTF_8));
            Toast.makeText(this, R.string.saved, Toast.LENGTH_SHORT).show();
        } catch (IOException | RuntimeException e) {
            Toast.makeText(this, R.string.not_saved, Toast.LENGTH_LONG).show();
        }
    }

    /** Called from the page. src/lib/native.ts holds the matching types. */
    private class Bridge {
        @JavascriptInterface
        public void saveBackup(String text, String fileName) {
            runOnUiThread(() -> {
                pendingBackup = text;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/json")
                        .putExtra(Intent.EXTRA_TITLE, fileName);
                try {
                    startActivityForResult(intent, SAVE);
                } catch (ActivityNotFoundException e) {
                    pendingBackup = null;
                    Toast.makeText(MainActivity.this, R.string.not_saved, Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void copy(String text) {
            runOnUiThread(() -> getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("KINETIX", text)));
        }

        @JavascriptInterface
        public void keepAwake(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }
    }

    /** Serves the app from its own files, lets brand searches through, and refuses everything else. */
    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            if (FOOD_HOSTS.contains(url.getHost()) && "https".equals(url.getScheme())) return null;
            if (HOST.equals(url.getHost()) && path != null && path.length() > 1) {
                try {
                    InputStream file = getAssets().open(path.substring(1));
                    return new WebResourceResponse(type(path), "utf-8", 200, "OK",
                            Collections.singletonMap("Cache-Control", "no-cache"), file);
                } catch (IOException e) {
                    // Falls through to 404.
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        private String type(String path) {
            String end = path.substring(path.lastIndexOf('.') + 1);
            switch (end) {
                case "js": return "text/javascript";
                case "woff2": return "font/woff2";
                case "webmanifest": return "application/manifest+json";
                default:
                    String known = MimeTypeMap.getSingleton().getMimeTypeFromExtension(end);
                    return known == null ? "application/octet-stream" : known;
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (HOST.equals(url.getHost())) return false;
            // The credit link opens in the browser, never inside the app.
            if (FOOD_HOSTS.contains(url.getHost()) && request.hasGesture()) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (ActivityNotFoundException e) {
                    // No browser. Nothing to open.
                }
            }
            return true;
        }

        /** Android can end the page's process to free memory. Start it again: everything is already saved. */
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            root.removeView(view);
            view.destroy();
            web = null;
            openPage();
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        /** The page asks when someone taps Scan. Only our own page gets the camera, and it gets nothing but the camera. */
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            Uri origin = request.getOrigin();
            String[] wanted = request.getResources();
            boolean ours = "https".equals(origin.getScheme()) && HOST.equals(origin.getHost());
            if (!ours || wanted.length != 1 || !PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(wanted[0])) {
                request.deny();
                return;
            }
            if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                request.grant(wanted);
                return;
            }
            if (pendingCamera != null) pendingCamera.deny();
            pendingCamera = request;
            requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA);
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest request) {
            if (pendingCamera == request) pendingCamera = null;
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (pendingFile != null) pendingFile.onReceiveValue(null);
            pendingFile = callback;
            // Any type: many file managers do not label .json files as JSON. The page checks the content.
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            try {
                startActivityForResult(intent, OPEN);
                return true;
            } catch (ActivityNotFoundException e) {
                pendingFile = null;
                return false;
            }
        }
    }
}
