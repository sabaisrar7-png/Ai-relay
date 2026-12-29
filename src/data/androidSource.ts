export interface AndroidSourceFile {
  path: string;
  label: string;
  language: 'kotlin' | 'xml';
  code: string;
}

export const ANDROID_SOURCE_FILES: AndroidSourceFile[] = [
  {
    path: 'app/src/main/java/com/relayhub/MainActivity.kt',
    label: 'MainActivity.kt',
    language: 'kotlin',
    code: `package com.relayhub

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.ValueCallback
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import com.relayhub.data.*
import com.relayhub.ui.RelayHubTheme
import com.relayhub.ui.TeamRelaySheet
import com.relayhub.web.PersistentWebViewHost
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        val store = ProjectStore(applicationContext)

        setContent {
            RelayHubTheme {
                RelayHubScreen(
                    store = store,
                    onRegisterFileCallback = { cb -> filePathCallback = cb },
                    consumeFileCallback = {
                        val cb = filePathCallback
                        filePathCallback = null
                        cb
                    }
                )
            }
        }
    }

    override fun onPause() {
        super.onPause()
        // Flush session cookies so Gemini, ChatGPT, and Claude stay signed in.
        CookieManager.getInstance().flush()
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RelayHubScreen(
    store: ProjectStore,
    onRegisterFileCallback: (ValueCallback<Array<Uri>>?) -> Unit,
    consumeFileCallback: () -> ValueCallback<Array<Uri>>?
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val state by store.stateFlow.collectAsState(initial = RelayAppState())

    var activeProvider by remember { mutableStateOf(AiProvider.CHATGPT) }
    var showProjectDrawer by remember { mutableStateOf(false) }
    var showTeamSheet by remember { mutableStateOf(false) }
    var handoffBanner by remember { mutableStateOf<HandoffBanner?>(null) }
    val webViews = remember { mutableStateMapOf<AiProvider, WebView>() }

    val fileChooserLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val uris = WebChromeClientHelper.parseResult(result.resultCode, result.data)
        consumeFileCallback()?.onReceiveValue(uris)
    }

    // Navigate WebView history before closing the activity.
    BackHandler(enabled = webViews[activeProvider]?.canGoBack() == true) {
        webViews[activeProvider]?.goBack()
    }

    val imeVisible = WindowInsets.ime.getBottom(LocalDensity.current) > 0
    val activeProject = state.activeProject

    fun copyToClipboard(label: String, text: String) {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        clipboard.setPrimaryClip(ClipData.newPlainText(label, text))
    }

    fun triggerHandoff() {
        val source = activeProvider
        val target = HandoffManager.pickNextProvider(
            current = source,
            order = activeProject.fallbackOrder,
            cooldowns = state.cooldowns
        ) ?: return

        val sourceWebView = webViews[source]
        val extractJs = HandoffManager.extractionScript()
        if (sourceWebView != null) {
            sourceWebView.evaluateJavascript(extractJs) { raw ->
                val transcript = HandoffManager.decodeJsString(raw)
                val prompt = HandoffManager.formatContinuationPrompt(
                    goal = activeProject.goal,
                    contextLog = activeProject.contextLog,
                    recentTranscript = transcript,
                    source = source
                )
                copyToClipboard("AI Relay Handoff", prompt)
                activeProvider = target
                handoffBanner = HandoffBanner(source, target, prompt)
            }
        }
    }

    Scaffold(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .imePadding(),
        topBar = {
            TopAppBar(
                title = { Text(activeProject.name, maxLines = 1) },
                actions = {
                    IconButton(onClick = { webViews[activeProvider]?.reload() }) {
                        Icon(Icons.Rounded.Refresh, contentDescription = "Reload active tab")
                    }
                    IconButton(onClick = { showProjectDrawer = true }) {
                        Icon(Icons.Rounded.FolderOpen, contentDescription = "Projects")
                    }
                    IconButton(onClick = { showTeamSheet = true }) {
                        Icon(Icons.Rounded.Groups, contentDescription = "Team Relay Mode")
                    }
                    FilledTonalButton(
                        onClick = ::triggerHandoff,
                        colors = ButtonDefaults.filledTonalButtonColors(
                            containerColor = MaterialTheme.colorScheme.primary,
                            contentColor = MaterialTheme.colorScheme.onPrimary
                        ),
                        modifier = Modifier.padding(end = 8.dp)
                    ) {
                        Text("Handoff")
                    }
                }
            )
        },
        bottomBar = {
            AnimatedVisibility(
                visible = !imeVisible,
                enter = slideInVertically { it },
                exit = slideOutVertically { it }
            ) {
                NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
                    AiProvider.entries.forEach { provider ->
                        val cooldownUntil = state.cooldowns[provider]
                        val onCooldown = cooldownUntil != null && cooldownUntil > System.currentTimeMillis()
                        NavigationBarItem(
                            selected = activeProvider == provider,
                            onClick = { activeProvider = provider },
                            icon = {
                                if (onCooldown) {
                                    BadgedBox(badge = { Badge { Text("CD") } }) {
                                        Icon(provider.icon, contentDescription = provider.label)
                                    }
                                } else {
                                    Icon(provider.icon, contentDescription = provider.label)
                                }
                            },
                            label = { Text(provider.label) }
                        )
                    }
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            PersistentWebViewHost(
                activeProvider = activeProvider,
                webViews = webViews,
                onShowFileChooser = { callback, intent ->
                    onRegisterFileCallback(callback)
                    fileChooserLauncher.launch(intent)
                    true
                }
            )

            handoffBanner?.let { banner ->
                Surface(
                    tonalElevation = 6.dp,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(12.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Switched to \${banner.to.label}")
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(onClick = {
                                webViews[banner.to]?.evaluateJavascript(
                                    HandoffManager.injectPromptScript(banner.prompt),
                                    null
                                )
                                handoffBanner = null
                            }) {
                                Text("Paste & Continue")
                            }
                            TextButton(onClick = { handoffBanner = null }) {
                                Text("Dismiss")
                            }
                        }
                    }
                }
            }
        }
    }

    if (showTeamSheet) {
        TeamRelaySheet(
            project = activeProject,
            activeProvider = activeProvider,
            onDismiss = { showTeamSheet = false },
            onPassToNext = { roleName, targetProvider, prompt ->
                scope.launch {
                    store.appendContext(
                        projectId = activeProject.id,
                        title = "\$roleName Checkpoint",
                        content = prompt.take(360),
                        source = activeProvider
                    )
                }
                copyToClipboard("Team Relay", prompt)
                activeProvider = targetProvider
                handoffBanner = HandoffBanner(activeProvider, targetProvider, prompt)
                showTeamSheet = false
            }
        )
    }
}`,
  },
  {
    path: 'app/src/main/java/com/relayhub/web/PersistentWebViewHost.kt',
    label: 'PersistentWebViewHost.kt',
    language: 'kotlin',
    code: `package com.relayhub.web

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.view.View
import android.view.ViewGroup
import android.webkit.*
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import com.relayhub.data.AiProvider

/**
 * Keeps all three WebViews mounted inside a single Box and toggles
 * View.VISIBLE / View.GONE so tab switching never reloads an active chat.
 */
@Composable
fun PersistentWebViewHost(
    activeProvider: AiProvider,
    webViews: MutableMap<AiProvider, WebView>,
    onShowFileChooser: (ValueCallback<Array<Uri>>, Intent) -> Boolean
) {
    Box(modifier = Modifier.fillMaxSize()) {
        AiProvider.entries.forEach { provider ->
            AndroidView(
                modifier = Modifier.fillMaxSize(),
                factory = { context ->
                    createConfiguredWebView(
                        context = context,
                        initialUrl = provider.url,
                        onShowFileChooser = onShowFileChooser
                    ).also { webViews[provider] = it }
                },
                update = { view ->
                    view.visibility = if (provider == activeProvider) View.VISIBLE else View.GONE
                }
            )
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
private fun createConfiguredWebView(
    context: android.content.Context,
    initialUrl: String,
    onShowFileChooser: (ValueCallback<Array<Uri>>, Intent) -> Boolean
): WebView {
    return WebView(context).apply {
        layoutParams = ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        )

        settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            userAgentString = cleanUserAgent(userAgentString)
        }

        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(this@apply, true)
        }

        webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean = false
        }

        webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                val intent = fileChooserParams?.createIntent() ?: return false
                if (filePathCallback == null) return false
                return onShowFileChooser(filePathCallback, intent)
            }
        }

        loadUrl(initialUrl)
    }
}

/**
 * Removes "; wv" and "Version/x.x" markers while keeping the device Chrome version.
 */
fun cleanUserAgent(raw: String): String {
    return raw
        .replace(Regex(";\\\\s*wv\\\\b"), "")
        .replace(Regex("\\\\bVersion/\\\\d+(?:\\\\.\\\\d+)*\\\\s*"), "")
        .replace(Regex("\\\\s{2,}"), " ")
        .trim()
}`,
  },
  {
    path: 'app/src/main/java/com/relayhub/data/HandoffManager.kt',
    label: 'HandoffManager.kt',
    language: 'kotlin',
    code: `package com.relayhub.data

import org.json.JSONObject

object HandoffManager {
    fun pickNextProvider(
        current: AiProvider,
        order: List<AiProvider>,
        cooldowns: Map<AiProvider, Long>,
        now: Long = System.currentTimeMillis()
    ): AiProvider? {
        val list = if (order.size == 3) order else AiProvider.entries
        val startIdx = list.indexOf(current)
        val rotated = if (startIdx == -1) list else list.drop(startIdx + 1) + list.take(startIdx)
        return rotated.firstOrNull { provider ->
            val expiry = cooldowns[provider] ?: 0L
            provider != current && expiry <= now
        }
    }

    fun formatContinuationPrompt(
        goal: String,
        contextLog: List<ContextEntry>,
        recentTranscript: String,
        source: AiProvider
    ): String {
        val summary = if (contextLog.isEmpty()) {
            "No saved checkpoints yet."
        } else {
            contextLog.takeLast(5).joinToString("\\n") { "- \${it.title}: \${it.content}" }
        }
        val transcript = recentTranscript.ifBlank {
            "(Unable to auto-extract DOM text from \${source.label}. Paste the last reply below.)"
        }
        return buildString {
            appendLine("You are taking over an active project because the previous AI (\${source.label}) hit its limit.")
            appendLine()
            appendLine("Project Goal: \$goal.")
            appendLine()
            appendLine("Work done so far:")
            appendLine(summary)
            appendLine()
            appendLine("Recent conversation:")
            appendLine(transcript)
            appendLine()
            append("Pick up seamlessly from the exact last point without repeating earlier work.")
        }
    }

    /**
     * Safely reads visible recent conversation text from the active WebView.
     */
    fun extractionScript(): String = """
        (function() {
          try {
            const blocks = document.querySelectorAll('article, [data-message-author-role], .markdown, .message-content');
            if (blocks.length > 0) {
              return Array.from(blocks).slice(-6).map(el => el.innerText.trim()).filter(Boolean).join('\\n\\n');
            }
            return (document.body.innerText || '').slice(-2200).trim();
          } catch (e) { return ''; }
        })();
    """.trimIndent()

    /**
     * Attempts best-effort prompt injection into textarea or contenteditable composers.
     */
    fun injectPromptScript(prompt: String): String {
        val escaped = JSONObject.quote(prompt)
        return """
            (function(text) {
              const target = document.querySelector('textarea, div[contenteditable="true"], [role="textbox"]');
              if (!target) return false;
              target.focus();
              if (target.tagName === 'TEXTAREA') {
                const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
                setter.call(target, text);
                target.dispatchEvent(new Event('input', { bubbles: true }));
              } else {
                document.execCommand('insertText', false, text);
              }
              return true;
            })(\$escaped);
        """.trimIndent()
    }

    fun decodeJsString(raw: String?): String {
        if (raw.isNullOrBlank() || raw == "null") return ""
        return runCatching {
            org.json.JSONTokener(raw).nextValue().toString()
        }.getOrDefault("")
    }
}`,
  },
  {
    path: 'app/src/main/java/com/relayhub/data/ProjectStore.kt',
    label: 'ProjectStore.kt',
    language: 'kotlin',
    code: `package com.relayhub.data

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.UUID

private val Context.relayDataStore by preferencesDataStore(name = "ai_relay_hub")

@Serializable
enum class AiProvider(val label: String, val url: String) {
    CHATGPT("ChatGPT", "https://chatgpt.com/"),
    CLAUDE("Claude", "https://claude.ai/"),
    GEMINI("Gemini", "https://gemini.google.com/")
}

@Serializable
data class ContextEntry(
    val id: String = UUID.randomUUID().toString(),
    val title: String,
    val content: String,
    val source: AiProvider,
    val createdAt: Long = System.currentTimeMillis()
)

@Serializable
data class ProjectRecord(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val goal: String,
    val contextLog: List<ContextEntry> = emptyList(),
    val fallbackOrder: List<AiProvider> = listOf(
        AiProvider.CHATGPT,
        AiProvider.CLAUDE,
        AiProvider.GEMINI
    )
)

@Serializable
data class RelayAppState(
    val activeProjectId: String = "coding",
    val projects: List<ProjectRecord> = listOf(
        ProjectRecord(
            id = "coding",
            name = "Coding Project",
            goal = "Build features cleanly with minimal regressions."
        ),
        ProjectRecord(
            id = "video",
            name = "Video Script",
            goal = "Write engaging technical walkthrough scripts."
        ),
        ProjectRecord(
            id = "homework",
            name = "Homework",
            goal = "Solve problems step by step with clear units."
        )
    ),
    val cooldowns: Map<AiProvider, Long> = emptyMap()
) {
    val activeProject: ProjectRecord
        get() = projects.firstOrNull { it.id == activeProjectId } ?: projects.first()
}

class ProjectStore(private val context: Context) {
    private val json = Json { ignoreUnknownKeys = true }
    private val stateKey = stringPreferencesKey("relay_state_json")

    val stateFlow: Flow<RelayAppState> = context.relayDataStore.data.map { prefs ->
        prefs[stateKey]?.let { raw ->
            runCatching { json.decodeFromString<RelayAppState>(raw) }.getOrNull()
        } ?: RelayAppState()
    }

    suspend fun setCooldown(provider: AiProvider, durationHours: Int) {
        val expiresAt = System.currentTimeMillis() + durationHours * 3_600_000L
        context.relayDataStore.edit { prefs ->
            val current = decode(prefs[stateKey])
            val next = current.copy(cooldowns = current.cooldowns + (provider to expiresAt))
            prefs[stateKey] = json.encodeToString(next)
        }
    }

    suspend fun appendContext(
        projectId: String,
        title: String,
        content: String,
        source: AiProvider
    ) {
        context.relayDataStore.edit { prefs ->
            val current = decode(prefs[stateKey])
            val updated = current.projects.map { project ->
                if (project.id != projectId) project
                else project.copy(
                    contextLog = project.contextLog + ContextEntry(
                        title = title,
                        content = content,
                        source = source
                    )
                )
            }
            prefs[stateKey] = json.encodeToString(current.copy(projects = updated))
        }
    }

    private fun decode(raw: String?): RelayAppState {
        return raw?.let { runCatching { json.decodeFromString<RelayAppState>(it) }.getOrNull() }
            ?: RelayAppState()
    }
}`,
  },
  {
    path: 'app/src/main/java/com/relayhub/ui/Theme.kt',
    label: 'Theme.kt',
    language: 'kotlin',
    code: `package com.relayhub.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val RelayDarkColors = darkColorScheme(
    primary = Color(0xFFE53935),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFF3A1416),
    onPrimaryContainer = Color(0xFFFFB4B2),
    background = Color(0xFF0D0D10),
    onBackground = Color(0xFFF5F5F7),
    surface = Color(0xFF17171D),
    onSurface = Color(0xFFF5F5F7),
    surfaceVariant = Color(0xFF1F1F27),
    onSurfaceVariant = Color(0xFFA1A1AA),
    outline = Color(0xFF282832)
)

@Composable
fun RelayHubTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = RelayDarkColors,
        content = content
    )
}`,
  },
  {
    path: 'app/src/main/AndroidManifest.xml',
    label: 'AndroidManifest.xml',
    language: 'xml',
    code: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />

    <application
        android:allowBackup="true"
        android:label="AI Relay Hub"
        android:supportsRtl="true"
        android:usesCleartextTraffic="false"
        android:theme="@android:style/Theme.Material.NoActionBar">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>`,
  },
  {
    path: 'app/src/main/java/com/relayhub/web/WebViewLruCache.kt',
    label: 'WebViewLruCache.kt',
    language: 'kotlin',
    code: `package com.relayhub.web

import android.webkit.WebView

/**
 * Keeps at most 5 active WebViews in memory using an access-ordered LRU map.
 * When a 6th AI is opened, the least-recently-used WebView is evicted and destroyed
 * cleanly so RAM usage stays bounded across 12+ built-in and custom AIs.
 */
class WebViewLruCache(private val maxActive: Int = 5) {
    private val cache = object : LinkedHashMap<String, WebView>(maxActive, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, WebView>?): Boolean {
            if (size > maxActive && eldest != null) {
                eldest.value.stopLoading()
                eldest.value.destroy()
                return true
            }
            return false
        }
    }

    fun get(providerId: String): WebView? = cache[providerId]

    fun put(providerId: String, webView: WebView) {
        cache[providerId] = webView
    }

    fun activeIds(): Set<String> = cache.keys.toSet()

    fun evict(providerId: String) {
        cache.remove(providerId)?.apply {
            stopLoading()
            destroy()
        }
    }

    fun clearAll() {
        cache.values.forEach {
            it.stopLoading()
            it.destroy()
        }
        cache.clear()
    }
}

object AiCatalog {
    val builtIn = listOf(
        "gemini" to "https://gemini.google.com/",
        "chatgpt" to "https://chatgpt.com/",
        "claude" to "https://claude.ai/",
        "deepseek" to "https://chat.deepseek.com/",
        "grok" to "https://grok.com/",
        "perplexity" to "https://www.perplexity.ai/",
        "qwen" to "https://chat.qwen.ai/",
        "kimi" to "https://kimi.ai/",
        "mistral" to "https://chat.mistral.ai/",
        "copilot" to "https://copilot.microsoft.com/",
        "meta_ai" to "https://www.meta.ai/",
        "meta_muse" to "https://muse.ai/"
    )
}`,
  },
  {
    path: 'app/src/main/java/com/relayhub/web/UnifiedChatBridge.kt',
    label: 'UnifiedChatBridge.kt',
    language: 'kotlin',
    code: `package com.relayhub.web

import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject

data class SiteAdapter(
    val inputSelector: String,
    val submitSelector: String,
    val replySelector: String
)

/**
 * Hybrid WebView Bridge: injects prompts into logged-in background WebViews,
 * submits them, and observes DOM changes via MutationObserver to stream the
 * finished reply back into the unified Jetpack Compose chat thread.
 */
object UnifiedChatBridge {
    private val adapters = mapOf(
        "chatgpt" to SiteAdapter("textarea, div[contenteditable='true']", "button[data-testid='send-button']", "article [data-message-author-role='assistant']"),
        "claude" to SiteAdapter("div[contenteditable='true']", "button[aria-label*='Send']", ".font-claude-message, .standard-markdown"),
        "gemini" to SiteAdapter("rich-textarea .ql-editor, div[contenteditable='true']", "button[aria-label*='Send']", "model-response, .model-response-text"),
        "deepseek" to SiteAdapter("textarea", "div[role='button']", ".ds-markdown"),
        "grok" to SiteAdapter("textarea", "button[type='submit']", ".response-content-markdown"),
        "default" to SiteAdapter("textarea, div[contenteditable='true'], [role='textbox']", "button[type='submit'], button[aria-label*='Send']", "article, .markdown, .message-content")
    )

    fun dispatchPrompt(
        webView: WebView,
        providerId: String,
        packagedPrompt: String,
        bridgeCallbackName: String = "RelayBridge"
    ) {
        val adapter = adapters[providerId] ?: adapters.getValue("default")
        val promptLiteral = JSONObject.quote(packagedPrompt)
        val script = """
            (function(text) {
              const input = document.querySelector(\${JSONObject.quote(adapter.inputSelector)});
              if (!input) { window.\$bridgeCallbackName?.onError('input_not_found'); return; }
              input.focus();
              if (input.tagName === 'TEXTAREA') {
                const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
                setter.call(input, text);
                input.dispatchEvent(new Event('input', { bubbles: true }));
              } else {
                document.execCommand('insertText', false, text);
              }
              const btn = document.querySelector(\${JSONObject.quote(adapter.submitSelector)});
              if (btn && !btn.disabled) btn.click();

              // Observe DOM updates until the assistant output stabilizes.
              let stableTimer = null;
              let lastText = '';
              const observer = new MutationObserver(() => {
                const nodes = document.querySelectorAll(\${JSONObject.quote(adapter.replySelector)});
                const latest = nodes.length ? nodes[nodes.length - 1].innerText.trim() : '';
                if (!latest || latest === lastText) return;
                lastText = latest;
                clearTimeout(stableTimer);
                stableTimer = setTimeout(() => {
                  observer.disconnect();
                  window.\$bridgeCallbackName?.onReplyCaptured(latest);
                }, 1400);
              });
              observer.observe(document.body, { childList: true, subtree: true, characterData: true });
            })(\$promptLiteral);
        """.trimIndent()
        webView.evaluateJavascript(script, null)
    }
}

class RelayJsInterface(
    private val onReply: (String) -> Unit,
    private val onFailure: (String) -> Unit
) {
    @JavascriptInterface
    fun onReplyCaptured(text: String) = onReply(text)

    @JavascriptInterface
    fun onError(code: String) = onFailure(code)
}`,
  },
];
