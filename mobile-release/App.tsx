import { StatusBar } from "expo-status-bar";
import { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { WebView } from "react-native-webview";
import type { WebViewNavigation } from "react-native-webview/lib/WebViewTypes";

const liveAppUrl = "https://nonamestudy.vercel.app";

export default function App() {
  const webViewRef = useRef<WebView>(null);
  const [currentUrl, setCurrentUrl] = useState(liveAppUrl);
  const [canGoBack, setCanGoBack] = useState(false);
  const [isLoadingPage, setIsLoadingPage] = useState(true);
  const [webError, setWebError] = useState<string | null>(null);

  const statusText = useMemo(() => {
    if (webError) {
      return "Could not reach NoNameStudy right now.";
    }

    if (isLoadingPage) {
      return "Opening your study space...";
    }

    return "Live app";
  }, [isLoadingPage, webError]);

  function handleNavigationChange(state: WebViewNavigation) {
    setCurrentUrl(state.url);
    setCanGoBack(state.canGoBack);
  }

  function handleReload() {
    setWebError(null);
    setIsLoadingPage(true);
    webViewRef.current?.reload();
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <View style={styles.container}>
        <View style={styles.topBar}>
          <View style={styles.brandWrap}>
            <Text style={styles.brandTitle}>NoNameStudy</Text>
            <Text style={styles.brandSubtitle}>{statusText}</Text>
          </View>
          <View style={styles.topBarActions}>
            {canGoBack ? (
              <Pressable style={styles.smallButton} onPress={() => webViewRef.current?.goBack()}>
                <Text style={styles.smallButtonText}>Back</Text>
              </Pressable>
            ) : null}
            <Pressable style={styles.smallButton} onPress={handleReload}>
              <Text style={styles.smallButtonText}>Reload</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.webviewCard}>
          <View style={styles.webviewHeader}>
            <View style={styles.webviewMeta}>
              <Text style={styles.webviewTitle}>NoNameStudy Live</Text>
              <Text style={styles.webviewUrl} numberOfLines={1}>
                {currentUrl}
              </Text>
            </View>
          </View>

          {isLoadingPage ? (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="small" color="#f7a63b" />
              <Text style={styles.loadingOverlayText}>Opening NoNameStudy...</Text>
            </View>
          ) : null}

          {webError ? (
            <View style={styles.errorCard}>
              <Text style={styles.errorTitle}>Connection problem</Text>
              <Text style={styles.errorBody}>{webError}</Text>
              <Pressable style={styles.primaryButton} onPress={handleReload}>
                <Text style={styles.primaryButtonText}>Try again</Text>
              </Pressable>
            </View>
          ) : (
            <WebView
              ref={webViewRef}
              source={{ uri: liveAppUrl }}
              onNavigationStateChange={handleNavigationChange}
              onLoadStart={() => {
                setIsLoadingPage(true);
                setWebError(null);
              }}
              onLoadEnd={() => setIsLoadingPage(false)}
              onError={(event) => {
                setIsLoadingPage(false);
                setWebError(event.nativeEvent.description || "The live site did not respond.");
              }}
              startInLoadingState
              javaScriptEnabled
              domStorageEnabled
              allowsBackForwardNavigationGestures
              style={styles.webview}
            />
          )}
        </View>
      </View>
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
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 10,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  brandWrap: {
    flex: 1,
    gap: 2,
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
  webviewCard: {
    flex: 1,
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
});
