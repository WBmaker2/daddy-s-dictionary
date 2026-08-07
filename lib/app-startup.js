function createAppStartup({ startOfflineReadiness, loadDictionary, onLoadFailure }) {
  let offlineReadinessStarted = false;

  function loadDictionaryWithOfflineReadiness() {
    if (!offlineReadinessStarted) {
      offlineReadinessStarted = true;

      try {
        startOfflineReadiness();
      } catch {
        // Offline setup is optional and must not prevent dictionary recovery.
      }
    }

    return loadDictionary().catch((error) => {
      try {
        onLoadFailure?.(error);
      } catch {
        // Recovery rendering must not hide the original load failure.
      }
      throw error;
    });
  }

  return { loadDictionary: loadDictionaryWithOfflineReadiness };
}

export { createAppStartup };
