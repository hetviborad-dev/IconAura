import React from 'react';
import { Alert, TouchableOpacity } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import SavedThemesScreen from '../src/screens/SavedThemesScreen';
import { getSavedThemes, unsaveTheme } from '../src/services/local/themeStorage';
import type { ThemeDefinition } from '../src/types/data';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('react-native-vector-icons/Ionicons', () => () => null);
jest.mock('../src/components/IconCanvas', () => () => null);
jest.mock('../src/components/FontText', () => jest.requireActual('react-native').Text);
jest.mock('../src/services/local/themeStorage', () => ({
  getSavedThemes: jest.fn(),
  unsaveTheme: jest.fn(),
}));

const theme: ThemeDefinition = {
  id: 'saved-theme',
  name: 'Saved theme',
  description: '',
  category: 'simple',
  featuredApps: [],
  icon: { type: 'color', value: '#fff' },
  background: { type: 'color', value: '#000' },
  isPremium: false,
  preview: { featuredApps: [], subtitle: '' },
  wallpapers: [],
};

it('removes a saved theme only after the user confirms', async () => {
  let renderer: ReactTestRenderer;
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.mocked(getSavedThemes).mockResolvedValue([theme]);
  jest.mocked(unsaveTheme).mockResolvedValue(true);

  const navigation = { goBack: jest.fn(), navigate: jest.fn() } as unknown as React.ComponentProps<typeof SavedThemesScreen>['navigation'];
  await act(async () => { renderer = create(<SavedThemesScreen navigation={navigation} />); });

  try {
    const trashButton = () => renderer.root.findAllByType(TouchableOpacity).find(
      button => button.props.accessibilityLabel === `Remove saved theme ${theme.name}`,
    );

    act(() => trashButton()!.props.onPress());
    const initialButtons = alert.mock.calls[0][2];
    expect(initialButtons?.find(button => button.text === 'Cancel')?.style).toBe('cancel');
    expect(unsaveTheme).not.toHaveBeenCalled();
    expect(trashButton()).toBeDefined();

    act(() => trashButton()!.props.onPress());
    const remove = alert.mock.calls[1][2]?.find(button => button.text === 'Remove');
    expect(remove?.style).toBe('destructive');
    await act(async () => { await remove?.onPress?.(); });

    expect(unsaveTheme).toHaveBeenCalledTimes(1);
    expect(unsaveTheme).toHaveBeenCalledWith(theme.id);
    expect(trashButton()).toBeUndefined();
  } finally {
    act(() => renderer.unmount());
    alert.mockRestore();
  }
});
