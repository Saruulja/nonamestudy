import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { WebView } from "react-native-webview";
import type { WebViewNavigation } from "react-native-webview/lib/WebViewTypes";

const savedUrlKey = "nonamestudy-mobile-url";
const androidEmulatorUrl = "http://10.0.2.2:3001";

function normalizeUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  return `http://${trimmed}`;
}

export default function App() {
  const webViewRef = useRef<WebView>(null);
  const [savedUrl, setSavedUrl] = useState("");
  const [draftUrl, setDraftUrl] = useState("");
  const [isHydrating, setIsHydrating] = useState(true);
  const [isEditingUrl, setIsEditingUrl] = useState(true);
  const [urlMessage, setUrlMessage] = useState<string | null>(null);
  const [currentUrl, setCurrentUrl] = useState("");
  const [canGoBack, setCanGoBack] = useState(false);
  const [isLoadingPage, setIsLoadingPage] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);

  const helperText = useMemo(() => {
    if (savedUrl) {
      return "Android wrapper for your real NoNameStudy site.";
    }

    return "Enter your local or live NoNameStudy URL to use the Android app.";
  }, [savedUrl]);

  useEffect(() => {
    let active = true;

    async function hydrateSavedUrl() {
      try {
        const stored = await AsyncStorage.getItem(savedUrlKey);
        if (!active) {
          return;
        }

        const nextUrl = stored?.trim() ?? "";
        setSavedUrl(nextUrl);
        setDraftUrl(nextUrl);
        setIsEditingUrl(!nextUrl);
      } finally {
        if (active) {
          setIsHydrating(false);
        }
      }
    }

    void hydrateSavedUrl();

    return () => {
      active = false;
    };
  }, []);

  async function handleSaveUrl() {
    const normalized = normalizeUrl(draftUrl);

    if (!normalized) {
      setUrlMessage("Enter a URL first.");
      return;
    }

    try {
      await AsyncStorage.setItem(savedUrlKey, normalized);
      setSavedUrl(normalized);
      setDraftUrl(normalized);
      setIsEditingUrl(false);
      setUrlMessage("Android app URL saved.");
      setWebError(null);
    } catch {
      setUrlMessage("Could not save that URL.");
    }
  }

  async function handleClearUrl() {
    try {
      await AsyncStorage.removeItem(savedUrlKey);
      setSavedUrl("");
      setDraftUrl("");
      setIsEditingUrl(true);
      setCurrentUrl("");
      setWebError(null);
      setUrlMessage("Saved URL removed.");
    } catch {
      setUrlMessage("Could not clear the saved URL.");
    }
  }

  function applyQuickUrl(value: string) {
    setDraftUrl(value);
    setUrlMessage(null);
  }

  function handleNavigationChange(state: WebViewNavigation) {
    setCurrentUrl(state.url);
    setCanGoBack(state.canGoBack);
  }

  function handleReload() {
    setWebError(null);
    webViewRef.current?.reload();
  }

  if (isHydrating) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="light" />
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color="#f7a63b" />
          <Text style={styles.loadingText}>Loading NoNameStudy Android...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.topBar}>
          <View style={styles.brandWrap}>
            <Text style={styles.brandTitle}>NoNameStudy</Text>
            <Text style={styles.brandSubtitle}>{helperText}</Text>
          </View>
          {savedUrl ? (
            <View style={styles.topBarActions}>
              <Pressable style={styles.smallButton} onPress={() => setIsEditingUrl((current) => !current)}>
                <Text style={styles.smallButtonText}>{isEditingUrl ? "Close" : "URL"}</Text>
              </Pressable>
              <Pressable style={styles.smallButton} onPress={handleReload}>
                <Text style={styles.smallButtonText}>Reload</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <View style={styles.urlCard}>
          <Text style={styles.cardTitle}>Android app source</Text>
          <Text style={styles.cardBody}>
            Use your local dev address like `192.168.x.x:3001`, or paste your live website URL.
          </Text>

          {isEditingUrl || !savedUrl ? (
            <>
              <TextInput
                value={draftUrl}
                onChangeText={(value) => {
                  setDraftUrl(value);
                  setUrlMessage(null);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                placeholder="http://192.168.1.5:3001"
                placeholderTextColor="#7d7568"
                style={styles.input}
              />

              <View style={styles.quickRow}>
                <Pressable style={styles.quickChip} onPress={() => applyQuickUrl(androidEmulatorUrl)}>
                  <Text style={styles.quickChipText}>Android emulator</Text>
                </Pressable>
                <Pressable style={styles.quickChip} onPress={() => applyQuickUrl("http://192.168.1.5:3001")}>
                  <Text style={styles.quickChipText}>Local Wi-Fi</Text>
                </Pressable>
              </View>

              <View style={styles.buttonRow}>
                <Pressable style={styles.primaryButton} onPress={() => void handleSaveUrl()}>
                  <Text style={styles.primaryButtonText}>Open app</Text>
                </Pressable>
                {savedUrl ? (
                  <Pressable style={styles.secondaryButton} onPress={() => setIsEditingUrl(false)}>
                    <Text style={styles.secondaryButtonText}>Cancel</Text>
                  </Pressable>
                ) : null}
              </View>
            </>
          ) : (
            <View style={styles.savedUrlWrap}>
              <Text style={styles.savedUrlLabel}>Current URL</Text>
              <Text style={styles.savedUrlText}>{savedUrl}</Text>
              <View style={styles.buttonRow}>
                <Pressable style={styles.secondaryButton} onPress={() => setIsEditingUrl(true)}>
                  <Text style={styles.secondaryButtonText}>Change URL</Text>
                </Pressable>
                <Pressable style={styles.ghostDangerButton} onPress={() => void handleClearUrl()}>
                  <Text style={styles.ghostDangerButtonText}>Clear</Text>
                </Pressable>
              </View>
            </View>
          )}

          {urlMessage ? <Text style={styles.inlineMessage}>{urlMessage}</Text> : null}
        </View>

        {savedUrl ? (
          <View style={styles.webviewCard}>
            <View style={styles.webviewHeader}>
              <View style={styles.webviewMeta}>
                <Text style={styles.webviewTitle}>Android preview</Text>
                <Text style={styles.webviewUrl} numberOfLines={1}>
                  {currentUrl || savedUrl}
                </Text>
              </View>
              {canGoBack ? (
                <Pressable style={styles.smallButton} onPress={() => webViewRef.current?.goBack()}>
                  <Text style={styles.smallButtonText}>Back</Text>
                </Pressable>
              ) : null}
            </View>

            {isLoadingPage ? (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator size="small" color="#f7a63b" />
                <Text style={styles.loadingOverlayText}>Opening your site...</Text>
              </View>
            ) : null}

            {webError ? (
              <View style={styles.errorCard}>
                <Text style={styles.errorTitle}>Could not open the site</Text>
                <Text style={styles.errorBody}>{webError}</Text>
                <Pressable style={styles.primaryButton} onPress={handleReload}>
                  <Text style={styles.primaryButtonText}>Try again</Text>
                </Pressable>
              </View>
            ) : (
              <WebView
                ref={webViewRef}
                source={{ uri: savedUrl }}
                onNavigationStateChange={handleNavigationChange}
                onLoadStart={() => {
                  setIsLoadingPage(true);
                  setWebError(null);
                }}
                onLoadEnd={() => setIsLoadingPage(false)}
                onError={(event) => {
                  setIsLoadingPage(false);
                  setWebError(event.nativeEvent.description || "The site did not respond.");
                }}
                startInLoadingState
                allowsBackForwardNavigationGestures
                javaScriptEnabled
                domStorageEnabled
                style={styles.webview}
              />
            )}
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Your Android app is ready</Text>
            <Text style={styles.emptyBody}>
              Save a URL above, then this app will open your real NoNameStudy site on Android.
            </Text>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#0f1115",
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    gap: 14,
  },
  loadingState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  loadingText: {
    color: "#f5f2ea",
    fontSize: 15,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  brandWrap: {
    flex: 1,
    gap: 4,
  },
  brandTitle: {
    color: "#f5f2ea",
    fontSize: 24,
    fontWeight: "700",
  },
  brandSubtitle: {
    color: "#9ea7b3",
    fontSize: 13,
    lineHeight: 18,
  },
  topBarActions: {
    flexDirection: "row",
    gap: 8,
  },
  smallButton: {
    minHeight: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    backgroundColor: "#171b22",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  smallButtonText: {
    color: "#f5f2ea",
    fontWeight: "600",
    fontSize: 13,
  },
  urlCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    backgroundColor: "#171b22",
    padding: 16,
    gap: 12,
  },
  cardTitle: {
    color: "#f5f2ea",
    fontSize: 18,
    fontWeight: "700",
  },
  cardBody: {
    color: "#a9b1bc",
    fontSize: 14,
    lineHeight: 21,
  },
  input: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    backgroundColor: "#0f1115",
    paddingHorizontal: 14,
    color: "#f5f2ea",
  },
  quickRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  quickChip: {
    borderRadius: 999,
    backgroundColor: "#222834",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  quickChipText: {
    color: "#d8e2f0",
    fontSize: 12,
    fontWeight: "600",
  },
  buttonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  primaryButton: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: "#5b7cfa",
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 14,
  },
  secondaryButton: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    backgroundColor: "#0f1115",
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryButtonText: {
    color: "#f5f2ea",
    fontWeight: "600",
    fontSize: 14,
  },
  ghostDangerButton: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(248,113,113,0.35)",
    backgroundColor: "#0f1115",
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  ghostDangerButtonText: {
    color: "#fca5a5",
    fontWeight: "600",
    fontSize: 14,
  },
  inlineMessage: {
    color: "#c7d2e0",
    fontSize: 13,
  },
  savedUrlWrap: {
    gap: 8,
  },
  savedUrlLabel: {
    color: "#8e98a6",
    fontSize: 12,
    textTransform: "uppercase",
  },
  savedUrlText: {
    color: "#f5f2ea",
    fontSize: 14,
    lineHeight: 20,
  },
  webviewCard: {
    flex: 1,
    minHeight: 300,
    overflow: "hidden",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    backgroundColor: "#171b22",
  },
  webviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255,255,255,0.06)",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  webviewMeta: {
    flex: 1,
    gap: 4,
  },
  webviewTitle: {
    color: "#f5f2ea",
    fontSize: 15,
    fontWeight: "700",
  },
  webviewUrl: {
    color: "#9ea7b3",
    fontSize: 12,
  },
  webview: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  loadingOverlay: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "#171b22",
  },
  loadingOverlayText: {
    color: "#c7d2e0",
    fontSize: 13,
  },
  errorCard: {
    flex: 1,
    alignItems: "flex-start",
    justifyContent: "center",
    gap: 10,
    padding: 16,
  },
  errorTitle: {
    color: "#f5f2ea",
    fontSize: 18,
    fontWeight: "700",
  },
  errorBody: {
    color: "#c7d2e0",
    fontSize: 14,
    lineHeight: 21,
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    backgroundColor: "#171b22",
    padding: 18,
    gap: 8,
  },
  emptyTitle: {
    color: "#f5f2ea",
    fontSize: 18,
    fontWeight: "700",
  },
  emptyBody: {
    color: "#a9b1bc",
    fontSize: 14,
    lineHeight: 21,
  },
});
