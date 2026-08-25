// App.js - SharedDBConsumer
// After SFDC login, shows contacts from SharedDBProvider via ContentProvider/Resolver.
// Stack: ProviderContacts (list) -> ProviderContact (edit/create)

import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import styles from './Styles';
import ProviderContactSearchScreen from './ProviderContactsSearchScreen';
import ProviderContactScreen from './ProviderContactScreen';

const Stack = createStackNavigator();

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="ProviderContacts"
        screenOptions={{
          headerStyle: styles.navBar,
          headerTitleStyle: styles.navBarTitleText,
          headerTintColor: 'white',
        }}
      >
        <Stack.Screen
          name="ProviderContacts"
          component={ProviderContactSearchScreen}
          options={{ title: 'Data from Provider' }}
        />
        <Stack.Screen
          name="ProviderContact"
          component={ProviderContactScreen}
          options={{ title: 'Contact' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
