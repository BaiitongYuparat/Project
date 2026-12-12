import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDispatch, useSelector } from "react-redux";

import { useAuth } from "../../components/auth/AuthProvider";
import { colors, heroShadow } from "../../constants/theme";
import StateView from "../../components/common/StateView";
import SavedLookGrid from "../../components/myoutfit/SavedLookGrid";
import TryOnHistory from "../../components/myoutfit/TryOnHistory";
import ProductCard from "../../components/shop/ProductCard";
import {
  getFavoriteProducts,
  removeFavorite,
} from "../../service/favoriteService";
import { getProducts, type Product } from "../../service/productService";
import type { RootState } from "../../store/store";
import {
  addFavoriteLocal,
  removeFavoriteLocal,
  setFavorites,
} from "../../store/favoriteSlice";
import {
  removeLook,
  startWithLook,
  startWithProduct,
  type SavedLook,
} from "../../store/tryOnSlice";

const TABS = [
  { key: "saved", label: "ที่บันทึกไว้", icon: "bookmark-outline" },
  { key: "history", label: "ประวัติการลอง", icon: "time-outline" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const NO_LOOKS: SavedLook[] = [];

export default function MyOutfitScreen() {
  const router = useRouter();
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { requireAuth } = useAuth();

  const user = useSelector((state: RootState) => state.user.user);
  const favoriteIds = useSelector((state: RootState) => state.favorite.ids);

  const [tab, setTab] = useState<TabKey>("saved");
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  // แท็บย่อยใน "ที่บันทึกไว้" (เหมือนเว็บ): สินค้าที่ถูกใจ | ลุคที่บันทึก
  const [savedView, setSavedView] = useState<"products" | "looks">("products");
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [historyKey, setHistoryKey] = useState(0);
  const looks =
    useSelector((state: RootState) => (user ? state.tryOn.looksByUser[user.id] : undefined)) ??
    NO_LOOKS;

  // สินค้าทั้งหมด — ใช้ทำรูปหน้าปกของลุคที่บันทึก
  useFocusEffect(
    useCallback(() => {
      if (!user || savedView !== "looks") return;
      getProducts()
        .then(setAllProducts)
        .catch((err) => console.log("Load products for looks failed:", err));
    }, [user, savedView]),
  );

  const handleApplyLook = (look: SavedLook) => {
    if (!requireAuth()) return;
    dispatch(startWithLook(look.id));
    router.navigate("/(tabs)/vto");
  };

  // โหลดรายการโปรดทุกครั้งที่กลับเข้าหน้านี้ (เผื่อกดหัวใจจากหน้าอื่นมา)
  useFocusEffect(
    useCallback(() => {
      if (!user) return;

      let cancelled = false;

      getFavoriteProducts()
        .then((data) => {
          if (cancelled) return;
          setProducts(data);
          setError("");
          dispatch(setFavorites(data.map((product) => product.id)));
        })
        .catch((err) => {
          console.log("Load favorites error:", err);
          if (!cancelled) setError("ไม่สามารถโหลดรายการโปรดได้");
        })
        .finally(() => {
          if (cancelled) return;
          setIsLoading(false);
          setIsRefreshing(false);
        });

      return () => {
        cancelled = true;
      };
      // reloadKey ใช้สั่งโหลดใหม่ตอนกด "ลองใหม่" / ดึงเพื่อรีเฟรช
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user, dispatch, reloadKey]),
  );

  // ซ่อนชิ้นที่เพิ่งกดเอาหัวใจออกทันที โดยไม่ต้องรอโหลดใหม่
  const savedProducts = useMemo(
    () => products.filter((product) => favoriteIds.includes(product.id)),
    [products, favoriteIds],
  );

  const reload = (mode: "retry" | "refresh") => {
    if (mode === "retry") {
      setError("");
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setReloadKey((key) => key + 1);
  };

  const handleTryOn = (product: Product) => {
    if (!requireAuth()) return;

    dispatch(startWithProduct(product.id));
    router.navigate("/(tabs)/vto");
  };

  const handleRemoveFavorite = (product: Product) => {
    dispatch(removeFavoriteLocal(product.id));

    removeFavorite(product.id).catch((err) => {
      console.log("Remove favorite error:", err);
      dispatch(addFavoriteLocal(product.id));
      Alert.alert("ไม่สำเร็จ", "อัปเดตรายการโปรดไม่สำเร็จ กรุณาลองใหม่");
    });
  };

  const cardWidth = (width - 32 - 12) / 2;

  const header = (
    <View className="mb-5">
      {/* Hero — การ์ดน้ำตาลเข้ม + วงแหวนทอง (ตามหน้า My Outfit ฝั่งเว็บ) */}
      <View
        className="overflow-hidden rounded-[32px] bg-espresso px-6 py-7"
        style={heroShadow}
      >
        <View
          pointerEvents="none"
          className="absolute -right-20 -top-20 h-64 w-64 rounded-full border border-gold/20"
        />
        <View
          pointerEvents="none"
          className="absolute -right-6 -top-6 h-40 w-40 rounded-full border border-gold/15"
        />

        <Text className="text-xs font-medium uppercase tracking-[4px] text-gold">
          My Wardrobe
        </Text>
        <Text className="mt-3 text-3xl font-semibold text-[#F7F1E6]">
          ชุด<Text className="font-normal italic text-gold-light">ของฉัน</Text>
        </Text>
        <Text className="mt-2 text-sm leading-6 text-[#F7F1E6]/70">
          ลุคที่คุณชอบ และทุกครั้งที่ได้ลองเป็นตัวเอง
        </Text>

        {user && (
          <View className="mt-5 flex-row gap-3">
            <View className="rounded-2xl border border-[#F7F1E6]/10 bg-white/5 px-5 py-3">
              <Text className="text-3xl text-gold-light">
                {savedProducts.length}
              </Text>
              <Text className="mt-1 text-xs text-[#F7F1E6]/60">
                ชิ้นที่บันทึก
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* แท็บ — เส้นใต้ทองเมื่อเลือก */}
      <View className="mt-6 flex-row gap-8 border-b border-espresso/10">
        {TABS.map((item) => {
          const active = tab === item.key;

          return (
            <Pressable
              key={item.key}
              onPress={() => setTab(item.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              className="flex-row items-center pb-3 active:opacity-70"
            >
              <Ionicons
                name={item.icon}
                size={16}
                color={active ? colors.goldDeep : "rgba(59,44,37,0.45)"}
              />
              <Text
                className={`ml-2 text-sm font-semibold ${
                  active ? "text-espresso" : "text-espresso/45"
                }`}
              >
                {item.label}
              </Text>
              {active && (
                <View className="absolute inset-x-0 -bottom-px h-[3px] rounded-t-full bg-gold" />
              )}
            </Pressable>
          );
        })}
      </View>

      {user && tab === "saved" && (
        <View className="mt-4 flex-row self-start rounded-full border border-espresso/[0.07] bg-white/80 p-1">
          {(
            [
              { key: "products", label: "สินค้า", icon: "heart-outline", count: savedProducts.length },
              { key: "looks", label: "ลุค", icon: "layers-outline", count: looks.length },
            ] as const
          ).map((v) => {
            const active = savedView === v.key;
            return (
              <Pressable
                key={v.key}
                onPress={() => setSavedView(v.key)}
                className={`flex-row items-center rounded-full px-4 py-2 ${active ? "bg-espresso" : ""}`}
              >
                <Ionicons name={v.icon} size={14} color={active ? colors.goldLight : "rgba(59,44,37,0.6)"} />
                <Text className={`ml-1.5 text-sm font-semibold ${active ? "text-white" : "text-espresso/60"}`}>
                  {v.label}
                </Text>
                <Text className={`ml-1.5 text-[11px] ${active ? "text-gold-light" : "text-espresso/40"}`}>
                  {v.count}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );

  const container = (children: React.ReactNode) => (
    <View
      className="flex-1 bg-cream px-4"
      style={{ paddingTop: insets.top + 12 }}
    >
      {header}
      {children}
    </View>
  );

  // ยังไม่ได้เข้าสู่ระบบ
  if (!user) {
    return container(
      <StateView
        icon="person-circle-outline"
        title="เข้าสู่ระบบเพื่อดูชุดของคุณ"
        message="บันทึกชุดที่ชอบ และดูประวัติการลองใส่ได้ทุกอุปกรณ์"
        actionLabel="เข้าสู่ระบบ"
        onAction={() => requireAuth()}
      />,
    );
  }

  // ประวัติการลอง / ลุคที่บันทึก — หน้าเลื่อนธรรมดา
  if (tab === "history" || savedView === "looks") {
    return (
      <View className="flex-1 bg-cream" style={{ paddingTop: insets.top + 12 }}>
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
          refreshControl={
            tab === "history" ? (
              <RefreshControl
                refreshing={false}
                onRefresh={() => setHistoryKey((k) => k + 1)}
                tintColor={colors.goldDeep}
              />
            ) : undefined
          }
        >
          {header}
          {tab === "history" ? (
            <TryOnHistory
              cardWidth={cardWidth}
              reloadKey={historyKey}
              onStartTryOn={() => router.navigate("/(tabs)/vto")}
            />
          ) : (
            <SavedLookGrid
              looks={looks}
              products={allProducts}
              cardWidth={cardWidth}
              onApply={handleApplyLook}
              onRemove={(look) => dispatch(removeLook({ userId: user.id, lookId: look.id }))}
              onStartTryOn={() => router.navigate("/(tabs)/vto")}
            />
          )}
        </ScrollView>
      </View>
    );
  }

  if (isLoading) {
    return container(
      <View className="items-center py-16">
        <ActivityIndicator color={colors.goldDeep} />
        <Text className="mt-3 text-sm text-[#8A7B72]">
          กำลังโหลดรายการโปรด...
        </Text>
      </View>,
    );
  }

  if (error) {
    return container(
      <StateView
        icon="alert-circle-outline"
        title="โหลดข้อมูลไม่สำเร็จ"
        message={`${error} กรุณาลองใหม่อีกครั้ง`}
        actionLabel="ลองใหม่"
        onAction={() => reload("retry")}
      />,
    );
  }

  return (
    <View
      className="flex-1 bg-cream"
      style={{ paddingTop: insets.top + 12 }}
    >
      <FlatList
        data={savedProducts}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: 32,
          gap: 18,
        }}
        ListHeaderComponent={header}
        renderItem={({ item }) => (
          <View style={{ width: cardWidth }}>
            <ProductCard
              product={item}
              isFavorite
              onPress={() =>
                router.push({
                  pathname: "/product/[id]",
                  params: { id: item.id },
                })
              }
              onToggleFavorite={() => handleRemoveFavorite(item)}
              onTryOn={() => handleTryOn(item)}
            />
          </View>
        )}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => reload("refresh")}
            tintColor={colors.goldDeep}
          />
        }
        ListEmptyComponent={
          <StateView
            icon="heart-outline"
            title="ยังไม่มีชุดที่บันทึกไว้"
            message="กดหัวใจที่สินค้าที่ชอบในหน้าร้าน แล้วจะมาอยู่ที่นี่"
            actionLabel="ไปเลือกสินค้า"
            onAction={() => router.navigate("/(tabs)/home")}
          />
        }
      />
    </View>
  );
}
