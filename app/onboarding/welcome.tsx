import React, { useState, useRef, useEffect } from 'react';
import { View, Image, TouchableOpacity, Dimensions, ScrollView, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { Text } from '../../components/ui/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import tw from '../../lib/tw';
import { COLORS, isDark, statusBarStyle } from '../../lib/constants';

const { width } = Dimensions.get('window');

// Screenshots with made-up data, 720 x 1080, one set for each mode
const SLIDES = [
  { label: 'Home with your balance', light: require('../../assets/onboarding/home-light.png'), dark: require('../../assets/onboarding/home-dark.png') },
  { label: 'Spending chart', light: require('../../assets/onboarding/chart-light.png'), dark: require('../../assets/onboarding/chart-dark.png') },
  { label: 'Activity list', light: require('../../assets/onboarding/activity-light.png'), dark: require('../../assets/onboarding/activity-dark.png') },
  { label: 'Budgets', light: require('../../assets/onboarding/budgets-light.png'), dark: require('../../assets/onboarding/budgets-dark.png') },
  { label: 'Bills', light: require('../../assets/onboarding/bills-light.png'), dark: require('../../assets/onboarding/bills-dark.png') },
  { label: 'Saving goals', light: require('../../assets/onboarding/goals-light.png'), dark: require('../../assets/onboarding/goals-dark.png') },
];

export default function WelcomeScreen() {
  const router = useRouter();
  const [activeIndex, setActiveIndex] = useState(0);
  // The picture takes whatever height the text and buttons leave, so short phones fit too
  const [areaHeight, setAreaHeight] = useState(0);
  const shotHeight = Math.max(0, Math.min(areaHeight, width * 1.05));
  const scrollViewRef = useRef<ScrollView>(null);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const scrollPosition = event.nativeEvent.contentOffset.x;
    const index = Math.round(scrollPosition / width);
    setActiveIndex(index);
  };

  useEffect(() => {
    let timer = setInterval(() => {
      const nextIndex = (activeIndex + 1) % SLIDES.length;
      scrollViewRef.current?.scrollTo({ x: nextIndex * width, animated: true });
    }, 3000);

    return () => clearInterval(timer);
  }, [activeIndex]);

  return (
    <SafeAreaView style={tw`flex-1 bg-card`}>
      <StatusBar style={statusBarStyle()} />
      <View style={tw`flex-1 justify-between pb-8`}>
        {/* Top Image Section (Swipeable Carousel) */}
        <View style={tw`flex-1 mt-6 mb-7`} onLayout={(e) => setAreaHeight(e.nativeEvent.layout.height)}>
          <ScrollView
            ref={scrollViewRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={handleScroll}
            scrollEventThrottle={16}
          >
            {SLIDES.map((slide, index) => (
              <View key={index} style={[{ width }, tw`items-center justify-center`]}>
                <View
                  style={{
                    width: shotHeight / 1.5,
                    height: shotHeight,
                    borderRadius: shotHeight * 0.065,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    overflow: 'hidden',
                  }}
                >
                  <Image
                    source={isDark() ? slide.dark : slide.light}
                    style={{ width: '100%', height: '100%' }}
                    resizeMode="cover"
                    accessibilityLabel={slide.label}
                  />
                </View>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* Text content */}
        <View style={tw`px-8 items-center`}>
          <Text style={tw`text-2xl font-extrabold text-center text-zinc-900 mb-4`}>
            Manage your finances{'\n'}with ease
          </Text>
          <Text style={tw`text-base text-zinc-500 text-center leading-relaxed mb-6 px-2`}>
            Empower your financial journey with simple, intuitive tools. Track expenses, monitor income, and achieve your goals with confidence.
          </Text>

          {/* Carousel dots indicator */}
          <View style={tw`flex-row justify-center items-center mb-6 gap-2`}>
            {SLIDES.map((_, index) => (
              <View
                key={index}
                style={[
                  tw`w-2 h-2 rounded-full`,
                  activeIndex === index ? tw`bg-ink` : tw`bg-zinc-200`
                ]}
              />
            ))}
          </View>
        </View>

        {/* Action Buttons */}
        <View style={tw`px-6 w-full gap-4`}>
          <TouchableOpacity
            style={tw`w-full bg-ink py-4 rounded-2xl`}
            activeOpacity={0.8}
            onPress={() => router.push('/onboarding/profile')}
          >
            <Text style={tw`text-center text-white font-bold text-lg`}>Log in</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={tw`w-full bg-zinc-100 py-4 rounded-2xl`}
            activeOpacity={0.8}
            onPress={() => router.push('/onboarding/profile')}
          >
            <Text style={tw`text-center text-zinc-900 font-bold text-lg`}>Sign up</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}
