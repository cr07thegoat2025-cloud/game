package com.emberfall.depths

import android.annotation.SuppressLint
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.os.Vibrator
import android.os.VibratorManager
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity

/**
 * Emberfall Depths — native Android shell.
 *
 * Hosts the TypeScript game engine inside a fullscreen WebView,
 * loading the game from bundled assets (assets/www/index.html).
 * Handles immersive mode, wake lock, haptics bridge, and the
 * hardware back button.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var wakeLock: PowerManager.WakeLock? = null

    @SuppressLint("SetJavaScriptEnabled", "MissingPermission")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Keep the screen on while playing
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        webView = WebView(this)
        setContentView(webView)

        configureWebView()
        enterImmersiveMode()
        acquireWakeLock()

        // Load the game from bundled assets
        webView.loadUrl("file:///android_asset/www/index.html")
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val settings: WebSettings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.allowUniversalAccessFromFileURLs = true
        settings.allowFileAccessFromFileURLs = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.textZoom = 100
        settings.loadsImagesAutomatically = true
        settings.blockNetworkImage = false
        settings.blockNetworkLoads = false
        // Allow the game to scale to the screen
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.setSupportZoom(false)

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                // Keep all navigation inside the WebView
                return false
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                super.onProgressChanged(view, newProgress)
            }
        }

        // Bridge for native haptics (called from JS via window.AndroidBridge.vibrate(ms))
        webView.addJavascriptInterface(AndroidBridge(this), "AndroidBridge")

        // Long-press should not select text / show context menu
        webView.setOnLongClickListener { true }
        webView.isLongClickable = false
    }

    private fun enterImmersiveMode() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val controller = window.insetsController
            controller?.let {
                it.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                it.systemBarsBehavior =
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPING
            }
        } else {
            @Suppress("DEPRECATION")
            val flags = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN)
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = flags
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            enterImmersiveMode()
        }
    }

    private fun acquireWakeLock() {
        try {
            val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = powerManager.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "EmberfallDepths::WakeLock"
            )
            wakeLock?.acquire(60 * 60 * 1000L) // 1 hour max
        } catch (e: Exception) {
            // Wake lock is best-effort
        }
    }

    private fun releaseWakeLock() {
        try {
            wakeLock?.let {
                if (it.isHeld) it.release()
            }
        } catch (e: Exception) {
            // Ignore
        }
        wakeLock = null
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        // Let the WebView handle game keys; intercept only Back
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            // Send Escape to the game instead of exiting
            webView.evaluateJavascript(
                "window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));", null
            )
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    override fun onPause() {
        super.onPause()
        webView.onPause()
        // Notify the game to save
        webView.evaluateJavascript(
            "if (typeof SaveSystem !== 'undefined') { SaveSystem.save(); }", null
        )
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
    }

    override fun onDestroy() {
        releaseWakeLock()
        webView.destroy()
        super.onDestroy()
    }

    /**
     * JavaScript bridge exposed to the game as window.AndroidBridge.
     * The game calls these for native features (haptics, etc.).
     */
    class AndroidBridge(private val activity: MainActivity) {

        @android.webkit.JavascriptInterface
        fun vibrate(milliseconds: Long) {
            try {
                val vibrator: Vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val manager = activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                    manager.defaultVibrator
                } else {
                    @Suppress("DEPRECATION")
                    activity.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
                }
                if (vibrator.hasVibrator()) {
                    vibrator.vibrate(milliseconds)
                }
            } catch (e: Exception) {
                // Haptics are best-effort
            }
        }

        @android.webkit.JavascriptInterface
        fun vibratePattern(pattern: LongArray, repeat: Int) {
            try {
                val vibrator: Vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val manager = activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                    manager.defaultVibrator
                } else {
                    @Suppress("DEPRECATION")
                    activity.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
                }
                if (vibrator.hasVibrator()) {
                    vibrator.vibrate(pattern, repeat)
                }
            } catch (e: Exception) {
                // Ignore
            }
        }

        @android.webkit.JavascriptInterface
        fun getAppVersion(): String {
            return try {
                val info = activity.packageManager.getPackageInfo(activity.packageName, 0)
                info.versionName ?: "1.0.0"
            } catch (e: Exception) {
                "1.0.0"
            }
        }

        @android.webkit.JavascriptInterface
        fun isNativeApp(): Boolean = true
    }
}
