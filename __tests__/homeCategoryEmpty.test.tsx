import React from 'react';
import { FlatList, StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import HomeScreen from '../src/screens/HomeScreen';
import { useSubscription } from '../src/context/SubscriptionContext';
import { fetchCategories, fetchThemesByCategory } from '../src/services/themeService';
import type { ThemeDefinition } from '../src/types/data';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('react-native-linear-gradient', () => jest.requireActual('react-native').View);
jest.mock('react-native-vector-icons/Ionicons', () => () => null);
jest.mock('../src/assets', () => ({ fonts: { regular: 'regular' } }));
jest.mock('../src/components', () => ({ ThemeCard: () => null }));
jest.mock('../src/components/ThemeCategorySection', () => () => null);
jest.mock('../src/components/AdBanner', () => () => null);
jest.mock('../src/components/FontText', () => jest.requireActual('react-native').Text);
jest.mock('../src/context/SubscriptionContext', () => ({ useSubscription: jest.fn() }));
jest.mock('../src/services/themeService', () => ({
  fetchCategories: jest.fn(),
  fetchThemesByCategory: jest.fn(),
}));

const theme: ThemeDefinition = {
  id: 'available-theme',
  name: 'Available theme',
  category: 'available',
  description: '',
  featuredApps: [],
  icon: { type: 'color', value: '#fff' },
  background: { type: 'color', value: '#000' },
  isPremium: false,
  preview: { featuredApps: [], subtitle: '' },
  wallpapers: [],
};

describe('Home category empty state', () => {
  let renderer: ReactTestRenderer;

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.mocked(useSubscription).mockReturnValue({
      isPremium: true, loading: false,
    } as ReturnType<typeof useSubscription>);
    jest.mocked(fetchCategories).mockResolvedValue([
      { id: 'empty', name: 'Empty' },
      { id: 'available', name: 'Available' },
    ]);

    const navigation = { navigate: jest.fn() } as unknown as React.ComponentProps<typeof HomeScreen>['navigation'];
    await act(async () => {
      renderer = create(<HomeScreen navigation={navigation} />);
    });
  });

  afterEach(() => act(() => renderer.unmount()));

  function selectCategory(id: string) {
    const tabs = renderer.root.findAllByType(FlatList).find(list => list.props.horizontal);
    act(() => {
      tabs!.props.renderItem({ item: id }).props.onPress(id);
    });
  }

  const getGrid = () => renderer.root.findAllByType(FlatList).find(list => !list.props.horizontal)!.props;

  it('centers the message after the selected category finishes loading empty', async () => {
    let resolveThemes: ((themes: ThemeDefinition[]) => void) | undefined;
    jest.mocked(fetchThemesByCategory).mockImplementation(() => new Promise(resolve => {
      resolveThemes = resolve;
    }));

    selectCategory('empty');
    expect(getGrid().ListEmptyComponent).toBeUndefined();

    await act(async () => { resolveThemes?.([]); });

    expect(getGrid().ListEmptyComponent.props.children).toBe('No themes found');
    expect(StyleSheet.flatten(getGrid().contentContainerStyle)).toMatchObject({
      flexGrow: 1,
      justifyContent: 'center',
      alignItems: 'center',
    });
  });

  it('keeps showing the selected category when another category finishes later', async () => {
    let resolveAvailable: ((themes: ThemeDefinition[]) => void) | undefined;
    jest.mocked(fetchThemesByCategory).mockImplementation(id => {
      if (id === 'empty') return Promise.resolve([]);
      return new Promise(resolve => { resolveAvailable = resolve; });
    });

    selectCategory('available');
    selectCategory('empty');
    await act(async () => { resolveAvailable?.([theme]); });

    expect(getGrid().data).toEqual([]);
    expect(getGrid().ListEmptyComponent.props.children).toBe('No themes found');

    selectCategory('available');
    expect(getGrid().data).toEqual([theme]);
    expect(fetchThemesByCategory).toHaveBeenCalledTimes(2);
  });
});
