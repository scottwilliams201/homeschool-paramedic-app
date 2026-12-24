import { Alert, Platform } from 'react-native';

// Alert does nothing in the browser version, so use the browser's own dialogs there.
export function say(title: string, text?: string) {
  if (Platform.OS === 'web') window.alert(text ? `${title}\n\n${text}` : title);
  else Alert.alert(title, text);
}
export function confirm(title: string, text: string, action: string, go: () => void) {
  if (Platform.OS === 'web') { if (window.confirm(`${title}\n\n${text}`)) go(); return; }
  Alert.alert(title, text, [{ text: 'Cancel', style: 'cancel' }, { text: action, style: 'destructive', onPress: go }]);
}
