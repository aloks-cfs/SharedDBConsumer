/*
 * ProviderContactsModule.kt
 *
 * React Native NativeModule (legacy bridge, backwards-compat with New Arch)
 * exposing the full CRUD surface of ProviderContactsRepository to JS.
 *
 * JS-callable methods
 * -------------------
 *  queryContacts()                       → Promise<Contact[]>
 *  insertContact(fields: Object)         → Promise<string|null>   new Id
 *  updateContact(sfId: string, fields)   → Promise<boolean>
 *  deleteContact(sfId: string)           → Promise<boolean>
 *
 * Events emitted
 * --------------
 *  "providerContactsChanged"  — fired whenever the Provider's ContentObserver
 *                               detects a notifyChange() from the Provider side.
 *
 * Threading
 * ---------
 *  Every method launches a coroutine on Dispatchers.IO via moduleScope.
 *  ContentObserver callbacks arrive on the main looper and emit to JS directly.
 *  No shared mutable state is accessed concurrently.
 */

package com.poc.consumer

import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class ProviderContactsModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    //region Constants
    companion object {
        private const val TAG = "ProviderContactsModule"
        const val MODULE_NAME = "ProviderContacts"
        const val EVENT_CONTACTS_CHANGED = "providerContactsChanged"
    }
    //endregion

    private val repository = ProviderContactsRepository(reactContext.applicationContext)
    private val moduleScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    //region Lifecycle
    // -----------------------------------------------------------------------
    // Lifecycle
    // -----------------------------------------------------------------------

    override fun getName(): String = MODULE_NAME

    override fun initialize() {
        super.initialize()
        Log.i(TAG, "[Consumer][Module] initialize() — registering ContentObserver")
        repository.observeChanges {
            Log.i(
                TAG,
                "[Consumer][Module] ContentObserver fired — emitting $EVENT_CONTACTS_CHANGED"
            )
            emitToJS(EVENT_CONTACTS_CHANGED)
        }
    }

    override fun onCatalystInstanceDestroy() {
        Log.i(TAG, "[Consumer][Module] onCatalystInstanceDestroy() — cleanup")
        repository.unregisterObserver()
        moduleScope.cancel()
        super.onCatalystInstanceDestroy()
    }
    //endregion

    //region Query
    // -----------------------------------------------------------------------
    // Query
    // -----------------------------------------------------------------------

    @ReactMethod
    fun queryContacts(promise: Promise) {
        Log.d(TAG, "[Consumer][Module] queryContacts()")
        val t0 = System.currentTimeMillis()
        moduleScope.launch {
            try {
                val contacts = repository.queryContacts()
                Log.i(
                    TAG,
                    "[Consumer][Module] queryContacts() — ${contacts.size} in ${System.currentTimeMillis() - t0}ms"
                )
                val arr: WritableArray = Arguments.createArray()
                for (c in contacts) {
                    arr.pushMap(contactToMap(c))
                }
                promise.resolve(arr)
            } catch (e: Exception) {
                Log.e(TAG, "[Consumer][Module] queryContacts() — exception, resolving []", e)
                promise.resolve(Arguments.createArray())
            }
        }
    }
    //endregion

    //region Insert
    // -----------------------------------------------------------------------
    // Insert
    // -----------------------------------------------------------------------

    /**
     * Creates a new contact in the Provider's SmartStore.
     *
     * [fields] is a JS object: { FirstName, LastName, Title, Email,
     *                             MobilePhone, Department }
     *
     * Resolves with the new record's Id string, or null on error.
     */
    @ReactMethod
    fun insertContact(fields: ReadableMap, promise: Promise) {
        Log.d(TAG, "[Consumer][Module] insertContact() fields=${fields.toHashMap()}")
        moduleScope.launch {
            try {
                val map = readableMapToStringMap(fields)
                val newId = repository.insertContact(map)
                Log.i(TAG, "[Consumer][Module] insertContact() — newId=$newId")
                promise.resolve(newId)
            } catch (e: Exception) {
                Log.e(TAG, "[Consumer][Module] insertContact() — exception", e)
                promise.resolve(null)
            }
        }
    }
    //endregion

    //region Update
    // -----------------------------------------------------------------------
    // Update
    // -----------------------------------------------------------------------

    /**
     * Updates an existing contact identified by [sfId].
     *
     * [fields] contains only the fields that changed.
     * Resolves with true if the update succeeded, false otherwise.
     */
    @ReactMethod
    fun updateContact(sfId: String, fields: ReadableMap, promise: Promise) {
        Log.d(TAG, "[Consumer][Module] updateContact() sfId=$sfId fields=${fields.toHashMap()}")
        moduleScope.launch {
            try {
                val map = readableMapToStringMap(fields)
                val result = repository.updateContact(sfId, map)
                Log.i(TAG, "[Consumer][Module] updateContact() — result=$result sfId=$sfId")
                promise.resolve(result)
            } catch (e: Exception) {
                Log.e(TAG, "[Consumer][Module] updateContact() — exception", e)
                promise.resolve(false)
            }
        }
    }
    //endregion

    //region Delete
    // -----------------------------------------------------------------------
    // Delete
    // -----------------------------------------------------------------------

    /**
     * Deletes (or soft-deletes) the contact with the given [sfId].
     * Resolves with true if a row was affected.
     */
    @ReactMethod
    fun deleteContact(sfId: String, promise: Promise) {
        Log.d(TAG, "[Consumer][Module] deleteContact() sfId=$sfId")
        moduleScope.launch {
            try {
                val result = repository.deleteContact(sfId)
                Log.i(TAG, "[Consumer][Module] deleteContact() — result=$result sfId=$sfId")
                promise.resolve(result)
            } catch (e: Exception) {
                Log.e(TAG, "[Consumer][Module] deleteContact() — exception", e)
                promise.resolve(false)
            }
        }
    }
    //endregion

    //region Internal helpers
    // -----------------------------------------------------------------------
    // Internal helpers
    // -----------------------------------------------------------------------

    private fun contactToMap(c: ProviderContact): WritableMap =
        Arguments.createMap().apply {
            putString("Id", c.id)
            putString("FirstName", c.firstName)
            putString("LastName", c.lastName)
            putString("Title", c.title)
            putString("Email", c.email)
            putString("MobilePhone", c.mobilePhone)
            putString("Department", c.department)
        }

    /**
     * Convert a [ReadableMap] from JS into a plain Map<String, String?>.
     * All values are converted to strings (or null) — ContentValues on the
     * Provider side only needs string types for our field set.
     */
    private fun readableMapToStringMap(map: ReadableMap): Map<String, String?> {
        val result = mutableMapOf<String, String?>()
        val iter = map.keySetIterator()
        while (iter.hasNextKey()) {
            val key = iter.nextKey()
            result[key] = if (map.isNull(key)) null else map.getString(key)
        }
        return result
    }

    private fun emitToJS(eventName: String) {
        if (!reactContext.hasActiveReactInstance()) {
            Log.w(TAG, "[Consumer][Module] emitToJS('$eventName') — no active React instance")
            return
        }
        try {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(eventName, null)
            Log.d(TAG, "[Consumer][Module] emitToJS('$eventName') — sent")
        } catch (e: Exception) {
            Log.e(TAG, "[Consumer][Module] emitToJS('$eventName') — failed", e)
        }
    }

    @ReactMethod
    fun addListener(eventName: String) {
        Log.d(TAG, "[Consumer][Module] addListener('$eventName')")
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        Log.d(TAG, "[Consumer][Module] removeListeners($count)")
    }
    //endregion
}
