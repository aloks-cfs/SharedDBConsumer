// ProviderContactScreen.js
// Edit / Create screen for contacts via ContentProvider CRUD.
// No StoreMgr or SmartStore dependency here.

import React from 'react';
import {
  Alert,
  ScrollView,
  View,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Button } from 'react-native-elements';
import NavImgButton from './NavImgButton';
import Field from './Field';
import providerContacts from './ProviderContactsModule';

const TAG = '[Consumer][ProviderContactScreen]';

const EDITABLE_FIELDS = [
  { key: 'FirstName', label: 'First name' },
  { key: 'LastName', label: 'Last name' },
  { key: 'Title', label: 'Title' },
  { key: 'MobilePhone', label: 'Mobile phone' },
  { key: 'Email', label: 'Email address' },
  { key: 'Department', label: 'Department' },
];

class ProviderContactScreen extends React.Component {
  constructor(props) {
    super(props);
    const contact = props.route?.params?.contact ?? {};
    this.state = {
      contact: { ...contact },
      isSaving: false,
      errorMsg: null,
    };
    this.isNewContact = !contact.Id;

    this.onBack = this.onBack.bind(this);
    this.onSave = this.onSave.bind(this);
    this.onChange = this.onChange.bind(this);
    this.onDeleteUndelete = this.onDeleteUndelete.bind(this);
  }

  componentDidMount() {
    this.setupHeader();
    console.log(
      TAG,
      'mounted, isNew:',
      this.isNewContact,
      'id:',
      this.state.contact.Id,
    );
  }

  componentDidUpdate(_, prevState) {
    if (
      prevState.contact.__locally_deleted__ !==
      this.state.contact.__locally_deleted__
    ) {
      this.setupHeader();
    }
  }

  setupHeader() {
    const isDeleted = this.state.contact.__locally_deleted__;
    this.props.navigation.setOptions({
      title: 'Contact',
      headerLeft: () => (
        <NavImgButton icon="arrow-back" color="white" onPress={this.onBack} />
      ),
      headerRight: () => (
        <View style={styles.headerRight}>
          <NavImgButton
            icon={isDeleted ? 'delete-restore' : 'delete'}
            iconType="material-community"
            onPress={this.onDeleteUndelete}
          />
        </View>
      ),
    });
  }

  // Back: discard new empty contact, otherwise just pop
  async onBack() {
    const { contact } = this.state;
    const nav = this.props.navigation;

    if (this.isNewContact && !this.hasAnyInput(contact)) {
      console.log(TAG, 'onBack: discarding empty new contact', contact.Id);
      if (contact.Id) {
        await providerContacts.deleteContact(contact.Id);
      }
    }
    nav.pop();
  }

  hasAnyInput(contact) {
    return EDITABLE_FIELDS.some(
      f => contact[f.key] != null && contact[f.key] !== '',
    );
  }

  onChange(fieldKey, fieldValue) {
    this.setState(prev => ({
      contact: { ...prev.contact, [fieldKey]: fieldValue },
    }));
  }

  // Save: update the record via ContentProvider
  async onSave() {
    const { contact } = this.state;
    const nav = this.props.navigation;

    console.log(TAG, 'onSave, id:', contact.Id);
    this.setState({ isSaving: true, errorMsg: null });

    try {
      const fields = {};
      for (const { key } of EDITABLE_FIELDS) {
        fields[key] = contact[key] ?? null;
      }

      const success = await providerContacts.updateContact(contact.Id, fields);
      console.log(TAG, 'onSave result:', success);

      if (success) {
        this.isNewContact = false;
        nav.pop();
      } else {
        this.setState({ isSaving: false, errorMsg: 'Save failed.' });
      }
    } catch (err) {
      console.error(TAG, 'onSave error:', err);
      this.setState({
        isSaving: false,
        errorMsg: 'Save error: ' + (err?.message || err),
      });
    }
  }

  // Delete with confirmation, or undelete
  async onDeleteUndelete() {
    const { contact } = this.state;
    const nav = this.props.navigation;
    const isDeleted = contact.__locally_deleted__;

    if (isDeleted) {
      // Undelete
      console.log(TAG, 'undeleting', contact.Id);
      this.setState({ isSaving: true, errorMsg: null });
      try {
        await providerContacts.updateContact(contact.Id, {
          __locally_deleted__: 'false',
          __local__: 'false',
        });
        nav.pop();
      } catch (err) {
        this.setState({
          isSaving: false,
          errorMsg: 'Undelete error: ' + err?.message,
        });
      }
    } else {
      // Delete with confirm
      Alert.alert(
        'Delete Contact',
        'Are you sure you want to delete this contact?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete',
            style: 'destructive',
            onPress: async () => {
              console.log(TAG, 'deleting', contact.Id);
              this.setState({ isSaving: true, errorMsg: null });
              try {
                await providerContacts.deleteContact(contact.Id);
                nav.pop();
              } catch (err) {
                this.setState({
                  isSaving: false,
                  errorMsg: 'Delete error: ' + err?.message,
                });
              }
            },
          },
        ],
      );
    }
  }

  renderError() {
    if (!this.state.errorMsg) return null;
    return (
      <View style={styles.errorBanner}>
        <Button
          icon={{ name: 'error', size: 15, color: 'white' }}
          title={this.state.errorMsg}
          buttonStyle={{ backgroundColor: 'red' }}
        />
      </View>
    );
  }

  renderSaveButton() {
    if (this.state.isSaving) {
      return (
        <View style={styles.saveArea}>
          <ActivityIndicator size="small" color="#0066cc" />
        </View>
      );
    }
    return (
      <View style={styles.saveArea}>
        <Button
          containerStyle={{ alignItems: 'stretch' }}
          icon={{ name: 'save' }}
          title="Save"
          onPress={this.onSave}
        />
      </View>
    );
  }

  render() {
    const { contact } = this.state;
    return (
      <ScrollView>
        <View style={this.props.style}>
          {this.renderError()}
          {EDITABLE_FIELDS.map(({ key, label }) => (
            <Field
              key={key}
              fieldLabel={label}
              fieldValue={contact[key] ?? ''}
              onChange={text => this.onChange(key, text)}
            />
          ))}
          {this.renderSaveButton()}
        </View>
      </ScrollView>
    );
  }
}

const styles = StyleSheet.create({
  headerRight: { flexDirection: 'row' },
  errorBanner: { marginTop: 10 },
  saveArea: { marginTop: 10, minHeight: 44, justifyContent: 'center' },
});

export default ProviderContactScreen;
