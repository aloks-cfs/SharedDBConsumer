// ProviderContactsModule.js
// JS bridge to native ProviderContacts module (ContentResolver CRUD)

import { NativeModules, NativeEventEmitter } from 'react-native';

const TAG = '[Consumer][ProviderContactsModule]';
const native = NativeModules.ProviderContacts;

if (!native) {
  console.warn(
    TAG,
    'NativeModules.ProviderContacts is undefined. Rebuild the app on Android.',
  );
}

const emitter = native ? new NativeEventEmitter(native) : null;
const CONTACTS_CHANGED_EVENT = 'providerContactsChanged';

// Query all contacts from Provider
async function queryContacts() {
  if (!native) {
    return [];
  }
  console.log(TAG, 'queryContacts()');
  const t0 = Date.now();
  try {
    const contacts = await native.queryContacts();
    console.log(
      TAG,
      `queryContacts() done: ${contacts.length} contacts in ${
        Date.now() - t0
      }ms`,
    );
    return contacts;
  } catch (err) {
    console.error(TAG, 'queryContacts() error:', err);
    return [];
  }
}

// Insert a new contact into Provider's SmartStore
async function insertContact(fields) {
  if (!native) {
    return null;
  }
  console.log(TAG, 'insertContact()', fields);
  try {
    const newId = await native.insertContact(fields);
    console.log(TAG, 'insertContact() newId:', newId);
    return newId;
  } catch (err) {
    console.error(TAG, 'insertContact() error:', err);
    return null;
  }
}

// Update an existing contact by its SF Id
async function updateContact(sfId, fields) {
  if (!native) {
    return false;
  }
  console.log(TAG, 'updateContact()', sfId, fields);
  try {
    const result = await native.updateContact(sfId, fields);
    console.log(TAG, 'updateContact() result:', result);
    return result;
  } catch (err) {
    console.error(TAG, 'updateContact() error:', err);
    return false;
  }
}

// Delete (or soft-delete) a contact by its SF Id
async function deleteContact(sfId) {
  if (!native) {
    return false;
  }
  console.log(TAG, 'deleteContact()', sfId);
  try {
    const result = await native.deleteContact(sfId);
    console.log(TAG, 'deleteContact() result:', result);
    return result;
  } catch (err) {
    console.error(TAG, 'deleteContact() error:', err);
    return false;
  }
}

// Subscribe to Provider change notifications (ContentObserver)
function addChangeListener(callback) {
  if (!emitter) {
    return null;
  }
  console.log(TAG, 'addChangeListener()');
  return emitter.addListener(CONTACTS_CHANGED_EVENT, () => {
    console.log(TAG, 'change event received');
    callback();
  });
}

function removeChangeListener(subscription) {
  if (subscription) {
    subscription.remove();
    console.log(TAG, 'removeChangeListener()');
  }
}

export default {
  queryContacts,
  insertContact,
  updateContact,
  deleteContact,
  addChangeListener,
  removeChangeListener,
  CONTACTS_CHANGED_EVENT,
};
