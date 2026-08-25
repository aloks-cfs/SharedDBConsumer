/*
 * ProviderContactsRepository.kt
 *
 * Repository wrapping ALL ContentResolver operations against the
 * SharedDBProvider ContentProvider.  Callers never see raw Cursor or
 * ContentValues objects — every public method is a suspending function
 * that returns typed Kotlin data or a simple Boolean/String result.
 *
 * Operations
 * ----------
 *  queryContacts()                        → List<ProviderContact>
 *  insertContact(fields)                  → String?  (new SF/local Id, or null on error)
 *  updateContact(sfId, fields)            → Boolean  (true = 1 row updated)
 *  deleteContact(sfId)                    → Boolean  (true = 1 row deleted/soft-deleted)
 *  observeChanges(onChange) / unregisterObserver()
 *
 * Threading
 * ---------
 *  All ContentResolver calls run on Dispatchers.IO.  ContentObserver callbacks
 *  are delivered on the main looper (Handler(Looper.getMainLooper())).
 *  No work ever touches the main thread directly.
 *
 * URI contract  (must match ContactsContentProvider)
 * ---------------------------------------------------
 *  collection : content://com.poc.provider.contacts/contacts
 *  single item: content://com.poc.provider.contacts/contacts/<sfId>
 */

package com.poc.consumer

import android.content.ContentValues
import android.content.Context
import android.database.ContentObserver
import android.database.Cursor
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

//region Data model
// ---------------------------------------------------------------------------
// Data model
// ---------------------------------------------------------------------------

data class ProviderContact(
    val id: String,
    val firstName: String?,
    val lastName: String?,
    val title: String?,
    val email: String?,
    val mobilePhone: String?,
    val department: String?
)
//endregion

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

class ProviderContactsRepository(private val context: Context) {

    //region Constants & Static Helpers
    companion object {
        private const val TAG = "ProviderContactsRepo"

        private const val AUTHORITY   = "com.poc.provider.contacts"
        private val COLLECTION_URI: Uri = Uri.parse("content://$AUTHORITY/contacts")

        private val PROJECTION = arrayOf(
            "Id", "FirstName", "LastName", "Title",
            "Email", "MobilePhone", "Department"
        )

        /** Build the single-item URI for update / delete. */
        private fun itemUri(sfId: String): Uri =
            Uri.withAppendedPath(COLLECTION_URI, sfId)
    }
    //endregion

    @Volatile private var activeObserver: ContentObserver? = null

    //region Query
    // -----------------------------------------------------------------------
    // Query
    // -----------------------------------------------------------------------

    suspend fun queryContacts(): List<ProviderContact> = withContext(Dispatchers.IO) {
        Log.d(TAG, "[Consumer][Repo] queryContacts()")
        val t0 = System.currentTimeMillis()
        var cursor: Cursor? = null
        return@withContext try {
            cursor = context.contentResolver.query(
                COLLECTION_URI, PROJECTION, null, null, "LastName ASC"
            )
            if (cursor == null) {
                Log.w(TAG, "[Consumer][Repo] queryContacts() — cursor null (Provider down?)")
                emptyList()
            } else {
                val list = mapCursor(cursor)
                Log.i(TAG, "[Consumer][Repo] queryContacts() — ${list.size} rows in ${System.currentTimeMillis()-t0}ms")
                list
            }
        } catch (e: SecurityException) {
            Log.e(TAG, "[Consumer][Repo] queryContacts() — SecurityException", e); emptyList()
        } catch (e: Exception) {
            Log.e(TAG, "[Consumer][Repo] queryContacts() — exception", e); emptyList()
        } finally {
            cursor?.close()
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
     * [fields] map: keys are field names (FirstName, LastName, …), values are
     * strings.  Returns the new record's SF/local Id string, or null on error.
     */
    suspend fun insertContact(fields: Map<String, String?>): String? =
        withContext(Dispatchers.IO) {
            Log.d(TAG, "[Consumer][Repo] insertContact() fields=$fields")
            try {
                val cv = buildContentValues(fields)
                val resultUri = context.contentResolver.insert(COLLECTION_URI, cv)
                val newId = resultUri?.lastPathSegment
                Log.i(TAG, "[Consumer][Repo] insertContact() — success newId=$newId uri=$resultUri")
                newId
            } catch (e: SecurityException) {
                Log.e(TAG, "[Consumer][Repo] insertContact() — SecurityException", e); null
            } catch (e: Exception) {
                Log.e(TAG, "[Consumer][Repo] insertContact() — exception", e); null
            }
        }
    //endregion

    //region Update
    // -----------------------------------------------------------------------
    // Update
    // -----------------------------------------------------------------------

    /**
     * Updates the contact identified by [sfId] in the Provider's SmartStore.
     *
     * [fields] map contains only the fields to change.  The Provider merges
     * them with the existing record.  Returns true if 1 row was updated.
     */
    suspend fun updateContact(sfId: String, fields: Map<String, String?>): Boolean =
        withContext(Dispatchers.IO) {
            Log.d(TAG, "[Consumer][Repo] updateContact() sfId=$sfId fields=$fields")
            try {
                val cv      = buildContentValues(fields)
                val updated = context.contentResolver.update(
                    itemUri(sfId), cv, null, null
                )
                Log.i(TAG, "[Consumer][Repo] updateContact() — rowsAffected=$updated sfId=$sfId")
                updated > 0
            } catch (e: SecurityException) {
                Log.e(TAG, "[Consumer][Repo] updateContact() — SecurityException", e); false
            } catch (e: Exception) {
                Log.e(TAG, "[Consumer][Repo] updateContact() — exception", e); false
            }
        }
    //endregion

    //region Delete
    // -----------------------------------------------------------------------
    // Delete
    // -----------------------------------------------------------------------

    /**
     * Deletes (or soft-deletes) the contact identified by [sfId].
     * The Provider decides whether to physically remove or mark
     * __locally_deleted__ based on whether the record originated from SF.
     * Returns true if 1 row was affected.
     */
    suspend fun deleteContact(sfId: String): Boolean =
        withContext(Dispatchers.IO) {
            Log.d(TAG, "[Consumer][Repo] deleteContact() sfId=$sfId")
            try {
                val deleted = context.contentResolver.delete(
                    itemUri(sfId), null, null
                )
                Log.i(TAG, "[Consumer][Repo] deleteContact() — rowsAffected=$deleted sfId=$sfId")
                deleted > 0
            } catch (e: SecurityException) {
                Log.e(TAG, "[Consumer][Repo] deleteContact() — SecurityException", e); false
            } catch (e: Exception) {
                Log.e(TAG, "[Consumer][Repo] deleteContact() — exception", e); false
            }
        }
    //endregion

    //region ContentObserver
    // -----------------------------------------------------------------------
    // ContentObserver
    // -----------------------------------------------------------------------

    fun observeChanges(onChange: () -> Unit) {
        unregisterObserver()
        val observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
            override fun onChange(selfChange: Boolean) {
                Log.i(TAG, "[Consumer][Repo] ContentObserver.onChange — Provider data changed")
                onChange()
            }
        }
        context.contentResolver.registerContentObserver(COLLECTION_URI, true, observer)
        activeObserver = observer
        Log.d(TAG, "[Consumer][Repo] observeChanges() — registered on $COLLECTION_URI")
    }

    fun unregisterObserver() {
        activeObserver?.let {
            context.contentResolver.unregisterContentObserver(it)
            activeObserver = null
            Log.d(TAG, "[Consumer][Repo] unregisterObserver() — removed")
        }
    }
    //endregion

    //region Helpers
    // -----------------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------------

    private fun mapCursor(cursor: Cursor): List<ProviderContact> {
        val iId    = cursor.getColumnIndex("Id")
        val iFn    = cursor.getColumnIndex("FirstName")
        val iLn    = cursor.getColumnIndex("LastName")
        val iTitle = cursor.getColumnIndex("Title")
        val iEmail = cursor.getColumnIndex("Email")
        val iMob   = cursor.getColumnIndex("MobilePhone")
        val iDept  = cursor.getColumnIndex("Department")
        Log.d(TAG, "[Consumer][Repo] mapCursor() count=${cursor.count} cols=${cursor.columnNames.joinToString()}")
        val list = mutableListOf<ProviderContact>()
        while (cursor.moveToNext()) {
            list.add(ProviderContact(
                id          = if (iId    >= 0) cursor.getString(iId)    ?: "" else "",
                firstName   = if (iFn    >= 0) cursor.getString(iFn)       else null,
                lastName    = if (iLn    >= 0) cursor.getString(iLn)       else null,
                title       = if (iTitle >= 0) cursor.getString(iTitle)    else null,
                email       = if (iEmail >= 0) cursor.getString(iEmail)    else null,
                mobilePhone = if (iMob   >= 0) cursor.getString(iMob)      else null,
                department  = if (iDept  >= 0) cursor.getString(iDept)     else null
            ))
        }
        return list
    }

    /** Convert a String-keyed map to [ContentValues], including null entries. */
    private fun buildContentValues(fields: Map<String, String?>): ContentValues {
        val cv = ContentValues(fields.size)
        for ((k, v) in fields) {
            if (v == null) cv.putNull(k) else cv.put(k, v)
        }
        return cv
    }
    //endregion
}
