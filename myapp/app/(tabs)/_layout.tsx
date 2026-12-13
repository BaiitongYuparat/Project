import { Tabs , useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Platform, View } from 'react-native';
import { TabsScreen } from 'react-native-screens/lib/typescript/components/tabs/screen';

export default function TabLayout() {
    
    return (
        <Tabs
            screenOptions={{
                tabBarActiveTintColor: '#A8854A', // ทองเข้มสำหรับแท็บที่เลือก (โทนเดียวกับเว็บ)
                tabBarInactiveTintColor: '#9A8577', // น้ำตาลอ่อนสำหรับแท็บที่ไม่ถูกเลือก
                tabBarStyle: {
                    backgroundColor: '#FFFFFF',
                    borderTopColor: 'rgba(59,44,37,0.07)',
                    height: Platform.OS === 'ios' ? 85 : 65, // ปรับความสูงของ tab bar ตามแพลตฟอร์ม
                    paddingBottom: Platform.OS === 'ios' ? 25 : 10, // ปรับ padding ด้านล่างตามแพลตฟอร์ม
                    paddingTop: 4, // เพิ่ม padding ด้านบน
                },
                tabBarLabelStyle: {
                    fontSize: 12,
                    fontWeight: '600',
                },
                headerShown: false,
            }}
        >
            <Tabs.Screen
                name="home"
                options={{
                    title: 'Home',

                    tabBarIcon: ({ size, focused }) => (
                        <Ionicons
                            name={focused ? 'home' : 'home-outline'}
                            size={size}
                            color={focused ? '#A8854A' : '#9A8577'}
                        />
                    ),
                }}
            />
            <Tabs.Screen
                name="stylist"
                options={{
                    title: 'Stylist',
                    tabBarIcon: ({ size, focused }) => (
                        <Ionicons
                            name={focused ? 'sparkles' : 'sparkles-outline'}
                            size={size}
                            color={focused ? '#A8854A' : '#9A8577'}
                        />
                    ),
                }}
            />

            <Tabs.Screen
                name="vto"
                options={{
                    title: 'Try-On',
                    tabBarIcon: ({ size }) => (
                        <View
                            style={{
                                width: 60,
                                height: 40,
                                borderRadius: 25,
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: '#3B2C25',
                                borderWidth: 1,
                                borderColor: 'rgba(201,166,107,0.5)',
                                marginTop: -18,
                                shadowColor: '#3B2C25',
                                shadowOffset: { width: 0, height: 8 },
                                shadowOpacity: 0.3,
                                shadowRadius: 12,
                                elevation: 6,

                            }}
                        >
                            <Ionicons
                                name="shirt-outline"
                                size={size}
                                color="#E3C891" />
                        </View>
                    ),
                }}
            />
            <Tabs.Screen
                name="myoutfit"
                options={{
                    title: 'My Outfit',
                    tabBarIcon: ({ size, focused }) => (

                        <Ionicons
                            name={focused ? 'heart' : 'heart-outline'}
                            size={size}
                            color={focused ? '#A8854A' : '#9A8577'}
                        />
                    ),
                }}
            />
            <Tabs.Screen
                name="profile"
                options={{
                    title: 'Profile',
                    tabBarIcon: ({ size, focused }) => (

                        <Ionicons
                            name={focused ? 'person' : 'person-outline'}
                            size={size}
                            color={focused ? '#A8854A' : '#9A8577'}
                        />
                    ),
                }}
            />
        </Tabs>
    );
}


