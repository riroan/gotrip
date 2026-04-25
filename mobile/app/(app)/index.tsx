import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LogOut } from "lucide-react-native";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { TripCard } from "@/components/TripCard";
import { EmptyState } from "@/components/EmptyState";
import { Fab } from "@/components/Fab";
import { IconButton } from "@/components/IconButton";
import { useLogout } from "@/lib/auth";
import { useTrips, type TripSummary } from "@/lib/trips";

// 홈 — 트립 리스트. 비어있으면 EmptyState. FAB 으로 신규 여행.
// 웹 app/(app)/page.tsx 의 RN 포트.
export default function Home() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const trips = useTrips();
  const logout = useLogout();

  const data: TripSummary[] = trips.data ?? [];
  const isInitial = trips.isLoading && data.length === 0;

  return (
    <View
      className="flex-1 bg-app"
      style={{ paddingTop: insets.top }}
    >
      {/* sticky 헤더 — BrandMark + 로그아웃 (임시; 추후 프로필 시트로 교체) */}
      <View
        className="flex-row items-center justify-between border-b border-line"
        style={{ paddingHorizontal: 20, paddingVertical: 12 }}
      >
        <BrandMark size="sm" />
        <IconButton
          label="로그아웃"
          size="sm"
          onPress={() => logout.mutate()}
        >
          <LogOut size={18} color="#8a93a8" strokeWidth={1.75} />
        </IconButton>
      </View>

      {isInitial ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#5eebdb" />
        </View>
      ) : data.length === 0 ? (
        <View
          className="flex-1"
          style={{ paddingHorizontal: 20, paddingTop: 16 }}
        >
          <EmptyState
            title="아직 여행이 없어"
            description={
              "첫 여행을 만들어봐.\n날짜와 가고 싶은 곳부터.\nDay 별로 장소를 추가하면 돼."
            }
            action={
              <Button
                size="lg"
                onPress={() => router.push("/(app)/trips/new")}
              >
                새 여행 만들기
              </Button>
            }
          />
        </View>
      ) : (
        <>
          {/* sticky 페이지 타이틀 — 스크롤해도 고정. */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "baseline",
              justifyContent: "space-between",
              paddingHorizontal: 20,
              paddingTop: 24,
              paddingBottom: 16,
            }}
          >
            <Text
              style={{
                color: "#f4f6fa",
                fontFamily: "Geist",
                fontWeight: "700",
                fontSize: 26,
                letterSpacing: -0.6,
              }}
            >
              내 여행
            </Text>
            <Text
              style={{
                color: "#525c73",
                fontFamily: "GeistMono",
                fontSize: 11,
                letterSpacing: 1.5,
                textTransform: "uppercase",
              }}
            >
              {data.length}
            </Text>
          </View>
          <FlatList
            data={data}
            keyExtractor={(t) => String(t.id)}
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingBottom: insets.bottom + 96,
              gap: 12,
            }}
            renderItem={({ item }) => (
              <TripCard
                trip={item}
                onPress={() => router.push(`/(app)/trips/${item.id}`)}
              />
            )}
            refreshControl={
              <RefreshControl
                refreshing={trips.isFetching && !isInitial}
                onRefresh={() => trips.refetch()}
                tintColor="#5eebdb"
              />
            }
          />
        </>
      )}

      {/* FAB — 항상 노출 (로딩 중이라도). 모바일 액션 일관성. */}
      <Fab label="새 여행" onPress={() => router.push("/(app)/trips/new")} />
    </View>
  );
}
