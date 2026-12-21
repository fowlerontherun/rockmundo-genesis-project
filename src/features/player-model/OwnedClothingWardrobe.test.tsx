import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { OwnedClothingWardrobe } from './OwnedClothingWardrobe';
const { mutate } = vi.hoisted(() => ({ mutate: vi.fn() }));
vi.mock('@/hooks/useSkinStore', () => ({
  useClothingItems: () => ({ data: [
    { id: 'owned', name: 'Stage Jeans', category: 'pants', wearable_slot: 'bottom' },
    { id: 'unowned', name: 'Unowned Tee', category: 't-shirt', wearable_slot: 'top' },
  ] }),
  useOwnedSkins: (profileId: string) => ({ data: [{ item_id: 'owned', item_type: 'clothing', is_equipped: profileId === 'character-two', selected_variant_key: 'blue', customization_config: { main: '#40566d' } }] }),
  useSaveClothingCustomization: () => ({ mutate, isPending: false, isError: false }),
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
it('equips only owned clothes for the selected character while retaining colour choices', () => {
  render(<MemoryRouter><OwnedClothingWardrobe profileId="character-one" /></MemoryRouter>);
  expect(screen.queryByText('Unowned Tee')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Equip Stage Jeans' }));
  expect(mutate).toHaveBeenCalledWith({ profileId: 'character-one', itemId: 'owned', variantKey: 'blue', zoneColours: { main: '#40566d' }, equipped: true });
});
it('removes the worn item for the new character without losing its dyes', () => {
  const wardrobe = (profileId: string) => <MemoryRouter><OwnedClothingWardrobe profileId={profileId} /></MemoryRouter>;
  const view = render(wardrobe('character-one'));
  view.rerender(wardrobe('character-two'));
  fireEvent.click(screen.getByRole('button', { name: 'Remove Stage Jeans' }));
  expect(mutate).toHaveBeenCalledWith({
    profileId: 'character-two', itemId: 'owned', variantKey: 'blue',
    zoneColours: { main: '#40566d' }, equipped: false,
  });
});
