# Emberfall Depths — ProGuard rules
# Minification is disabled for now; these rules are placeholders.

# Keep the JavaScript bridge class (called from WebView JS)
-keepclassmembers class com.emberfall.depths.MainActivity$AndroidBridge {
    public <methods>;
}

# Keep WebView related
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
