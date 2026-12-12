export type UserRole = 'buyer' | 'individual_seller' | 'vendor';
export type ConditionType = 'first_hand' | 'second_hand';
export type TransactionType = 'buy' | 'sell' | 'swap' | 'rent';

export interface NeighborhoodLocation { latitude: number; longitude: number; localityName: string }
export interface AppUser { id: string; username: string; email: string; avatarUrl?: string; role: UserRole | 'admin'; isAdmin?: boolean; isVerified?: boolean; isBanned?: boolean; averageRating?: number; reviewCount?: number; vendorVerified: boolean; vendorSubscriptionActive?: boolean; vendorSubscriptionExpiresAt?: string; location?: NeighborhoodLocation; radiusPreference: number }
export interface ListingDraft { title: string; description: string; category: string; conditionType: ConditionType; transactionTypes: TransactionType[]; price: number; rentalDetails?: { pricePerDay: number; securityDeposit: number }; images: string[]; location: NeighborhoodLocation }
export interface Listing extends ListingDraft { id: string; ownerId: string; ownerName: string; ownerRole?: UserRole; ownerAvatarUrl?: string; vendorVerified?: boolean; ownerVerified?: boolean; ownerAverageRating?: number; ownerReviewCount?: number; ownerCreatedAt?: string; ownerResponseTimeMinutes?: number; status: 'active' | 'reserved' | 'sold' | 'rented' | 'inactive'; distanceKm?: number; createdAt: string }
export interface RequestedBundleItem { title: string; category?: string }
export interface BundleMatch { seller: Pick<AppUser, 'id' | 'username' | 'avatarUrl' | 'role' | 'vendorVerified'>; overlap: number; requestedCount: number; matchPercent: number; distanceKm: number; matchedItems: { requestedItem: RequestedBundleItem; listing: Listing; score: number }[] }
export type DepositState = 'not_applicable' | 'not_collected' | 'held_in_escrow' | 'refunded_to_buyer' | 'deducted_for_damage';
export interface SalesTransaction { id: string; _id?: string; listingId: Listing | { _id: string; title: string; images: string[]; status: Listing['status'] }; buyerId: { username: string }; sellerId: string | { _id?: string; username: string }; type: 'sale' | 'rental' | 'swap'; amount: number; depositAmount?: number; depositState?: DepositState; status: 'completed' | 'pending_pickup' | 'approved'; createdAt: string }
export interface SalesSummary { earnings: number; pendingPickup: number; transactions: SalesTransaction[] }
export interface ChatParticipant { id: string; username: string; avatarUrl?: string; role: UserRole; vendorVerified: boolean }
export interface ChatThread { id: string; listing: { id: string; title: string; images: string[]; ownerId: string }; participants: ChatParticipant[]; lastMessage: string; updatedAt: string }
export interface ChatMessage { id: string; chatId: string; senderId: string | { id: string; username: string }; text: string; kind: 'text' | 'offer' | 'cash_offer' | 'trade_offer'; offer?: { type: 'cash' | 'trade'; amount?: number; itemDescription?: string; status?: 'pending' | 'accepted' | 'rejected'; transactionId?: string }; createdAt: string }
