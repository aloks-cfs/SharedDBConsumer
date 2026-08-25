/*
 * ProviderContactsPackage.kt
 *
 * ReactPackage that registers ProviderContactsModule with the RN bridge.
 * Added manually to MainApplication.getPackages() — autolink can't
 * discover app-internal modules.
 */

package com.poc.consumer

import android.util.Log
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class ProviderContactsPackage : ReactPackage {

    companion object {
        private const val TAG = "ProviderContactsPackage"
    }

    override fun createNativeModules(
        reactContext: ReactApplicationContext
    ): List<NativeModule> {
        Log.d(TAG, "[Consumer][Package] createNativeModules — registering ProviderContactsModule")
        return listOf(ProviderContactsModule(reactContext))
    }

    override fun createViewManagers(
        reactContext: ReactApplicationContext
    ): List<ViewManager<*, *>> = emptyList()
}
