import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { deletePhoto, photoUri, storePhoto } from '../lib/profilePhoto';

export interface UserProfile {
  fullName: string;
  designation: string;
  occupation: string;
}

interface UserContextType {
  profile: UserProfile | null;
  /** Address of the profile picture, or null to show initials. */
  photo: string | null;
  /** Copies the picked picture into the app. Throws if it cannot be used. */
  setPhoto: (sourceUri: string, originalName: string) => Promise<void>;
  removePhoto: () => Promise<void>;
  hasCompletedOnboarding: boolean;
  isLoading: boolean;
  saveProfile: (profile: UserProfile) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  clearUserData: () => void;
}

const PROFILE_STORAGE_KEY = '@cashbook_user_profile';
const ONBOARDING_COMPLETED_KEY = '@cashbook_onboarding_completed';
// Kept apart from the profile, so saving the profile or restoring a backup leaves it alone
const PHOTO_KEY = '@cashbook_profile_photo';

const UserContext = createContext<UserContextType | null>(null);

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [photoName, setPhotoName] = useState<string | null>(null);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const [storedProfile, onboardingStatus, storedPhoto] = await Promise.all([
          AsyncStorage.getItem(PROFILE_STORAGE_KEY),
          AsyncStorage.getItem(ONBOARDING_COMPLETED_KEY),
          AsyncStorage.getItem(PHOTO_KEY),
        ]);
        setPhotoName(storedPhoto);

        if (storedProfile) {
          setProfile(JSON.parse(storedProfile));
        }
        
        if (onboardingStatus === 'true') {
          setHasCompletedOnboarding(true);
        }
      } catch (error) {
        console.error('Failed to load user data:', error);
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, []);

  const saveProfile = useCallback(async (newProfile: UserProfile) => {
    try {
      await AsyncStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(newProfile));
      setProfile(newProfile);
    } catch (error) {
      console.error('Failed to save profile:', error);
    }
  }, []);

  const completeOnboarding = useCallback(async () => {
    try {
      await AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, 'true');
      setHasCompletedOnboarding(true);
    } catch (error) {
      console.error('Failed to complete onboarding:', error);
    }
  }, []);

  const setPhoto = useCallback(async (sourceUri: string, originalName: string) => {
    const fileName = storePhoto(sourceUri, originalName);
    await AsyncStorage.setItem(PHOTO_KEY, fileName);
    deletePhoto(photoName);
    setPhotoName(fileName);
  }, [photoName]);

  const removePhoto = useCallback(async () => {
    await AsyncStorage.removeItem(PHOTO_KEY);
    deletePhoto(photoName);
    setPhotoName(null);
  }, [photoName]);

  const clearUserData = useCallback(() => {
    deletePhoto(photoName);
    setPhotoName(null);
    setProfile(null);
    setHasCompletedOnboarding(false);
  }, [photoName]);

  return (
    <UserContext.Provider
      value={{
        profile,
        photo: photoName ? photoUri(photoName) : null,
        setPhoto,
        removePhoto,
        hasCompletedOnboarding,
        isLoading,
        saveProfile,
        completeOnboarding,
        clearUserData,
      }}
    >
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
}
