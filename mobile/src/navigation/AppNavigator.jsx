import React, { useEffect } from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { NotificationsProvider, useNotifications } from '../context/NotificationsContext';
import { listenForPush, registerForPush } from '../notifications/push';
import SplashScreen from '../screens/SplashScreen';
import LoginScreen from '../screens/auth/LoginScreen';
import SignupScreen from '../screens/auth/SignupScreen';
import HomeScreen from '../screens/home/HomeScreen';
import CauseDetailScreen from '../screens/causes/CauseDetailScreen';
import DonationScreen from '../screens/donations/DonationScreen';
import DonationSuccessScreen from '../screens/donations/DonationSuccessScreen';
import MyDonationsScreen from '../screens/donations/MyDonationsScreen';
import DonationTrackingScreen from '../screens/donations/DonationTrackingScreen';
import RecurringDonationsScreen from '../screens/donations/RecurringDonationsScreen';
import EventsScreen from '../screens/events/EventsScreen';
import EventDetailScreen from '../screens/events/EventDetailScreen';
import VolunteerProfileScreen from '../screens/volunteer/VolunteerProfileScreen';
import MyAssignmentsScreen from '../screens/volunteer/MyAssignmentsScreen';
import NotificationsScreen from '../screens/notifications/NotificationsScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const TAB_ICONS = {
  Home: 'home',
  Events: 'calendar',
  MyDonations: 'heart',
  Notifications: 'notifications',
  Profile: 'person',
};

// Opens the screen a notification is about.
export function openNotificationTarget(navigation, data) {
  if (!data) return;
  if (data.event_id) navigation.navigate('EventDetail', { eventId: data.event_id });
  else if (data.donation_id) navigation.navigate('DonationTracking', { donationId: data.donation_id });
}

function MainTabs({ navigation }) {
  const { unreadCount, refreshUnread } = useNotifications();

  // Push: register this device after login; refresh the badge when one
  // arrives; open the related screen when one is tapped.
  useEffect(() => {
    registerForPush();
    return listenForPush({
      onReceive: () => refreshUnread(),
      onTap: (data) => {
        refreshUnread();
        openNotificationTarget(navigation, data);
      },
    });
  }, [navigation, refreshUnread]);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: '#1d4ed8',
        tabBarInactiveTintColor: '#64748b',
        tabBarIcon: ({ color, size, focused }) => (
          <Ionicons name={focused ? TAB_ICONS[route.name] : `${TAB_ICONS[route.name]}-outline`} size={size} color={color} />
        ),
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Events" component={EventsScreen} />
      <Tab.Screen name="MyDonations" component={MyDonationsScreen} options={{ title: 'Donations' }} />
      <Tab.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ title: 'Alerts', tabBarBadge: unreadCount > 0 ? (unreadCount > 99 ? '99+' : unreadCount) : undefined }}
      />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

function SignedInStack() {
  return (
    <NotificationsProvider>
      <Stack.Navigator initialRouteName="Main" screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Main" component={MainTabs} />
        <Stack.Screen name="CauseDetail" component={CauseDetailScreen} />
        <Stack.Screen name="Donation" component={DonationScreen} />
        <Stack.Screen name="DonationSuccess" component={DonationSuccessScreen} />
        <Stack.Screen name="DonationTracking" component={DonationTrackingScreen} />
        <Stack.Screen name="RecurringDonations" component={RecurringDonationsScreen} />
        <Stack.Screen name="EventDetail" component={EventDetailScreen} />
        <Stack.Screen name="VolunteerProfile" component={VolunteerProfileScreen} />
        <Stack.Screen name="MyAssignments" component={MyAssignmentsScreen} />
      </Stack.Navigator>
    </NotificationsProvider>
  );
}

export default function AppNavigator() {
  const { user, loading } = useAuth();

  if (loading) {
    return <SplashScreen />;
  }

  if (user) return <SignedInStack />;

  return (
    <Stack.Navigator initialRouteName="Login" screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Signup" component={SignupScreen} />
    </Stack.Navigator>
  );
}
