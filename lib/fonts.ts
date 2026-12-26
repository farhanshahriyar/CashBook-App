/**
 * Font files per family. Only Inter (the default and fallback) and the chosen font are
 * loaded at start-up; the rest load when the font list is opened or a font is picked.
 * Each file is imported from its own folder so unused styles stay out of the app.
 */
import type { FontFamily } from '../contexts/FontContext';

import { Inter_300Light } from '@expo-google-fonts/inter/300Light';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';
import { Inter_900Black } from '@expo-google-fonts/inter/900Black';
import { Roboto_300Light } from '@expo-google-fonts/roboto/300Light';
import { Roboto_400Regular } from '@expo-google-fonts/roboto/400Regular';
import { Roboto_500Medium } from '@expo-google-fonts/roboto/500Medium';
import { Roboto_700Bold } from '@expo-google-fonts/roboto/700Bold';
import { Roboto_900Black } from '@expo-google-fonts/roboto/900Black';
import { OpenSans_300Light } from '@expo-google-fonts/open-sans/300Light';
import { OpenSans_400Regular } from '@expo-google-fonts/open-sans/400Regular';
import { OpenSans_500Medium } from '@expo-google-fonts/open-sans/500Medium';
import { OpenSans_600SemiBold } from '@expo-google-fonts/open-sans/600SemiBold';
import { OpenSans_700Bold } from '@expo-google-fonts/open-sans/700Bold';
import { OpenSans_800ExtraBold } from '@expo-google-fonts/open-sans/800ExtraBold';
import { Montserrat_300Light } from '@expo-google-fonts/montserrat/300Light';
import { Montserrat_400Regular } from '@expo-google-fonts/montserrat/400Regular';
import { Montserrat_500Medium } from '@expo-google-fonts/montserrat/500Medium';
import { Montserrat_600SemiBold } from '@expo-google-fonts/montserrat/600SemiBold';
import { Montserrat_700Bold } from '@expo-google-fonts/montserrat/700Bold';
import { Montserrat_800ExtraBold } from '@expo-google-fonts/montserrat/800ExtraBold';
import { Montserrat_900Black } from '@expo-google-fonts/montserrat/900Black';
import { Poppins_300Light } from '@expo-google-fonts/poppins/300Light';
import { Poppins_400Regular } from '@expo-google-fonts/poppins/400Regular';
import { Poppins_500Medium } from '@expo-google-fonts/poppins/500Medium';
import { Poppins_600SemiBold } from '@expo-google-fonts/poppins/600SemiBold';
import { Poppins_700Bold } from '@expo-google-fonts/poppins/700Bold';
import { Poppins_800ExtraBold } from '@expo-google-fonts/poppins/800ExtraBold';
import { Poppins_900Black } from '@expo-google-fonts/poppins/900Black';
import { Lato_300Light } from '@expo-google-fonts/lato/300Light';
import { Lato_400Regular } from '@expo-google-fonts/lato/400Regular';
import { Lato_700Bold } from '@expo-google-fonts/lato/700Bold';
import { Lato_900Black } from '@expo-google-fonts/lato/900Black';
import { Raleway_300Light } from '@expo-google-fonts/raleway/300Light';
import { Raleway_400Regular } from '@expo-google-fonts/raleway/400Regular';
import { Raleway_500Medium } from '@expo-google-fonts/raleway/500Medium';
import { Raleway_600SemiBold } from '@expo-google-fonts/raleway/600SemiBold';
import { Raleway_700Bold } from '@expo-google-fonts/raleway/700Bold';
import { Raleway_800ExtraBold } from '@expo-google-fonts/raleway/800ExtraBold';
import { Raleway_900Black } from '@expo-google-fonts/raleway/900Black';
import { Lora_400Regular } from '@expo-google-fonts/lora/400Regular';
import { Lora_500Medium } from '@expo-google-fonts/lora/500Medium';
import { Lora_600SemiBold } from '@expo-google-fonts/lora/600SemiBold';
import { Lora_700Bold } from '@expo-google-fonts/lora/700Bold';
import { Merriweather_300Light } from '@expo-google-fonts/merriweather/300Light';
import { Merriweather_400Regular } from '@expo-google-fonts/merriweather/400Regular';
import { Merriweather_500Medium } from '@expo-google-fonts/merriweather/500Medium';
import { Merriweather_600SemiBold } from '@expo-google-fonts/merriweather/600SemiBold';
import { Merriweather_700Bold } from '@expo-google-fonts/merriweather/700Bold';
import { Merriweather_800ExtraBold } from '@expo-google-fonts/merriweather/800ExtraBold';
import { Merriweather_900Black } from '@expo-google-fonts/merriweather/900Black';
import { PlayfairDisplay_400Regular } from '@expo-google-fonts/playfair-display/400Regular';
import { PlayfairDisplay_500Medium } from '@expo-google-fonts/playfair-display/500Medium';
import { PlayfairDisplay_600SemiBold } from '@expo-google-fonts/playfair-display/600SemiBold';
import { PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display/700Bold';
import { PlayfairDisplay_800ExtraBold } from '@expo-google-fonts/playfair-display/800ExtraBold';
import { PlayfairDisplay_900Black } from '@expo-google-fonts/playfair-display/900Black';
import { Gelasio_400Regular } from '@expo-google-fonts/gelasio/400Regular';
import { Gelasio_500Medium } from '@expo-google-fonts/gelasio/500Medium';
import { Gelasio_600SemiBold } from '@expo-google-fonts/gelasio/600SemiBold';
import { Gelasio_700Bold } from '@expo-google-fonts/gelasio/700Bold';
import { Tinos_400Regular } from '@expo-google-fonts/tinos/400Regular';
import { Tinos_700Bold } from '@expo-google-fonts/tinos/700Bold';

export const FONT_FILES: Record<FontFamily, Record<string, number>> = {
  Inter: {
    'Inter-Light': Inter_300Light,
    'Inter-Regular': Inter_400Regular,
    'Inter-Medium': Inter_500Medium,
    'Inter-SemiBold': Inter_600SemiBold,
    'Inter-Bold': Inter_700Bold,
    'Inter-ExtraBold': Inter_800ExtraBold,
    'Inter-Black': Inter_900Black,
  },
  Roboto: {
    'Roboto-Light': Roboto_300Light,
    'Roboto-Regular': Roboto_400Regular,
    'Roboto-Medium': Roboto_500Medium,
    'Roboto-Bold': Roboto_700Bold,
    'Roboto-Black': Roboto_900Black,
  },
  OpenSans: {
    'OpenSans-Light': OpenSans_300Light,
    'OpenSans-Regular': OpenSans_400Regular,
    'OpenSans-Medium': OpenSans_500Medium,
    'OpenSans-SemiBold': OpenSans_600SemiBold,
    'OpenSans-Bold': OpenSans_700Bold,
    'OpenSans-ExtraBold': OpenSans_800ExtraBold,
  },
  Montserrat: {
    'Montserrat-Light': Montserrat_300Light,
    'Montserrat-Regular': Montserrat_400Regular,
    'Montserrat-Medium': Montserrat_500Medium,
    'Montserrat-SemiBold': Montserrat_600SemiBold,
    'Montserrat-Bold': Montserrat_700Bold,
    'Montserrat-ExtraBold': Montserrat_800ExtraBold,
    'Montserrat-Black': Montserrat_900Black,
  },
  Poppins: {
    'Poppins-Light': Poppins_300Light,
    'Poppins-Regular': Poppins_400Regular,
    'Poppins-Medium': Poppins_500Medium,
    'Poppins-SemiBold': Poppins_600SemiBold,
    'Poppins-Bold': Poppins_700Bold,
    'Poppins-ExtraBold': Poppins_800ExtraBold,
    'Poppins-Black': Poppins_900Black,
  },
  Lato: {
    'Lato-Light': Lato_300Light,
    'Lato-Regular': Lato_400Regular,
    'Lato-Bold': Lato_700Bold,
    'Lato-Black': Lato_900Black,
  },
  Raleway: {
    'Raleway-Light': Raleway_300Light,
    'Raleway-Regular': Raleway_400Regular,
    'Raleway-Medium': Raleway_500Medium,
    'Raleway-SemiBold': Raleway_600SemiBold,
    'Raleway-Bold': Raleway_700Bold,
    'Raleway-ExtraBold': Raleway_800ExtraBold,
    'Raleway-Black': Raleway_900Black,
  },
  Lora: {
    'Lora-Regular': Lora_400Regular,
    'Lora-Medium': Lora_500Medium,
    'Lora-SemiBold': Lora_600SemiBold,
    'Lora-Bold': Lora_700Bold,
  },
  Merriweather: {
    'Merriweather-Light': Merriweather_300Light,
    'Merriweather-Regular': Merriweather_400Regular,
    'Merriweather-Medium': Merriweather_500Medium,
    'Merriweather-SemiBold': Merriweather_600SemiBold,
    'Merriweather-Bold': Merriweather_700Bold,
    'Merriweather-ExtraBold': Merriweather_800ExtraBold,
    'Merriweather-Black': Merriweather_900Black,
  },
  PlayfairDisplay: {
    'PlayfairDisplay-Regular': PlayfairDisplay_400Regular,
    'PlayfairDisplay-Medium': PlayfairDisplay_500Medium,
    'PlayfairDisplay-SemiBold': PlayfairDisplay_600SemiBold,
    'PlayfairDisplay-Bold': PlayfairDisplay_700Bold,
    'PlayfairDisplay-ExtraBold': PlayfairDisplay_800ExtraBold,
    'PlayfairDisplay-Black': PlayfairDisplay_900Black,
  },
  Gelasio: {
    'Gelasio-Regular': Gelasio_400Regular,
    'Gelasio-Medium': Gelasio_500Medium,
    'Gelasio-SemiBold': Gelasio_600SemiBold,
    'Gelasio-Bold': Gelasio_700Bold,
  },
  Tinos: {
    'Tinos-Regular': Tinos_400Regular,
    'Tinos-Bold': Tinos_700Bold,
  },
};

/** Every family, for the font list previews. */
export const ALL_FONT_FILES: Record<string, number> = Object.assign({}, ...Object.values(FONT_FILES));
