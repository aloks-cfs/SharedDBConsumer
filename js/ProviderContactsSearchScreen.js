// ProviderSearchScreen.js
// Main screen: shows contacts from SharedDBProvider via ContentResolver.
// Supports: list, pull-to-refresh, auto-refresh on Provider changes, add, tap to edit.

import React from 'react';
import {
  View,
  FlatList,
  ActivityIndicator,
  Text,
  StyleSheet,
  RefreshControl,
  Alert,
} from 'react-native';
import { oauth } from 'react-native-force';
import ContactCell from './ContactCell';
import NavImgButton from './NavImgButton';
import providerContacts from './ProviderContactsModule';

const TAG = '[Consumer][ProviderSearchScreen]';

class ProviderContactSearchScreen extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      isLoading: true,
      isRefreshing: false,
      isAdding: false,
      contacts: [],
      errorMsg: null,
      fetchDurationMs: null,
      fetchCount: 0,
    };
    this.changeSub = null;

    this.fetchContacts = this.fetchContacts.bind(this);
    this.onProviderChanged = this.onProviderChanged.bind(this);
    this.onRefresh = this.onRefresh.bind(this);
    this.onAdd = this.onAdd.bind(this);
    this.onLogout = this.onLogout.bind(this);
    this.selectContact = this.selectContact.bind(this);
    this.extractKey = this.extractKey.bind(this);
    this.renderRow = this.renderRow.bind(this);
    this.updateHeader = this.updateHeader.bind(this);
  }

  componentDidMount() {
    console.log(TAG, 'mounted');

    this.updateHeader();
    this.fetchContacts('initial');
    this.changeSub = providerContacts.addChangeListener(this.onProviderChanged);
  }

  // Build the header with the title and a smaller timing subtitle underneath.
  // The subtitle updates on every fetch.
  updateHeader() {
    const { fetchDurationMs, fetchCount } = this.state;
    this.props.navigation.setOptions({
      headerTitle: () => (
        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitleText}>Data from Provider</Text>
          {fetchDurationMs != null && (
            <Text style={styles.headerSubtitleText}>
              Time to Fetch : {fetchDurationMs}ms for {fetchCount} record
              {fetchCount !== 1 ? 's' : ''}
            </Text>
          )}
        </View>
      ),
      headerRight: () => (
        <View style={styles.headerButtons}>
          <NavImgButton icon="add" onPress={this.onAdd} />
          <NavImgButton
            icon="logout"
            iconType="material-community"
            onPress={this.onLogout}
          />
        </View>
      ),
    });
  }

  componentWillUnmount() {
    console.log(TAG, 'unmounting');
    providerContacts.removeChangeListener(this.changeSub);
    this.changeSub = null;
  }

  // Fetch contacts from Provider
  async fetchContacts(reason = 'initial') {
    console.log(TAG, 'fetchContacts reason:', reason);
    this.setState({
      isLoading: reason === 'initial',
      isRefreshing: reason === 'pullToRefresh',
      errorMsg: null,
    });
    const startTime = Date.now();
    try {
      const contacts = await providerContacts.queryContacts();
      const durationMs = Date.now() - startTime;
      console.log(TAG, 'fetchContacts got', contacts.length, 'in', durationMs, 'ms');
      this.setState(
        {
          contacts,
          isLoading: false,
          isRefreshing: false,
          fetchDurationMs: durationMs,
          fetchCount: contacts.length,
        },
        this.updateHeader,
      );
    } catch (err) {
      console.error(TAG, 'fetchContacts error:', err);
      this.setState({
        isLoading: false,
        isRefreshing: false,
        errorMsg: err?.message || String(err),
      });
    }
  }

  // ContentObserver fired, for silent re-fetch
  onProviderChanged() {
    console.log(TAG, 'onProviderChanged, re-fetching');
    this.fetchContacts('observer');
  }

  onRefresh() {
    this.fetchContacts('pullToRefresh');
  }

  // Create a placeholder contact, then navigate to edit screen
  async onAdd() {
    console.log(TAG, 'onAdd: inserting placeholder');
    this.setState({ isAdding: true });
    try {
      const newId = await providerContacts.insertContact({
        FirstName: null,
        LastName: null,
        Title: null,
        Email: null,
        MobilePhone: null,
        Department: null,
      });
      console.log(TAG, 'onAdd: placeholder id:', newId);
      this.setState({ isAdding: false });

      if (newId) {
        this.props.navigation.push('ProviderContact', {
          contact: {
            Id: newId,
            FirstName: null,
            LastName: null,
            Title: null,
            Email: null,
            MobilePhone: null,
            Department: null,
          },
        });
      } else {
        Alert.alert('Error', 'Could not create new contact in Provider.');
      }
    } catch (err) {
      console.error(TAG, 'onAdd error:', err);
      this.setState({ isAdding: false });
      Alert.alert('Error', 'Could not create contact: ' + err?.message);
    }
  }

  onLogout() {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [{ text: 'Cancel' }, { text: 'OK', onPress: () => oauth.logout() }],
      { cancelable: true },
    );
  }

  selectContact(contact) {
    console.log(TAG, 'selectContact id:', contact.Id);
    this.props.navigation.push('ProviderContact', { contact });
  }

  extractKey(item) {
    return 'provider-' + item.Id;
  }

  renderRow({ item }) {
    const contact = {
      __local__: false,
      __locally_updated__: false,
      __locally_created__: false,
      __locally_deleted__: false,
      __last_error__: null,
      ...item,
    };
    return (
      <ContactCell
        contact={contact}
        onSelect={() => this.selectContact(item)}
      />
    );
  }

  render() {
    const { isLoading, isRefreshing, isAdding, contacts, errorMsg } =
      this.state;

    if (isLoading) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#e31837" />
          <Text style={styles.loadingText}>
            Loading contacts from Provider...
          </Text>
        </View>
      );
    }

    if (isAdding) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#0066cc" />
          <Text style={styles.loadingText}>Creating new contact...</Text>
        </View>
      );
    }

    if (errorMsg) {
      return (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      );
    }

    if (contacts.length === 0) {
      return (
        <View style={styles.centered}>
          <Text style={styles.emptyText}>
            No contacts from Provider.{'\n'}
            Ensure SharedDBProvider is installed, logged in, and has synced
            data.
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.container}>
        <FlatList
          data={contacts}
          keyExtractor={this.extractKey}
          renderItem={this.renderRow}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={this.onRefresh}
              colors={['#e31837']}
              tintColor="#e31837"
            />
          }
          ListHeaderComponent={
            <Text style={styles.countBanner}>
              {contacts.length} contact{contacts.length !== 1 ? 's' : ''} from
              Provider
            </Text>
          }
        />
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#fff',
  },
  headerButtons: { flexDirection: 'row' },
  headerTitleContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  headerTitleText: {
    color: 'white',
    fontSize: 26,
    fontWeight: 'bold',
  },
  headerSubtitleText: {
    color: '#fff',
    fontSize: 11,
    paddingLeft: 8,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 15,
    color: '#555',
    textAlign: 'center',
  },
  errorText: {
    fontSize: 14,
    color: '#c0392b',
    textAlign: 'center',
    lineHeight: 22,
  },
  emptyText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
  },
  countBanner: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    fontSize: 13,
    color: '#888',
    backgroundColor: '#f7f7f7',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd',
  },
});

export default ProviderContactSearchScreen;
