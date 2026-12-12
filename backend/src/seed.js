import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from './models/User.js';
import { Listing } from './models/Listing.js';

if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI before running the seed script.');
if (process.env.NODE_ENV === 'production') throw new Error('The sample marketplace seed is for development only.');

const seller = await User.findOneAndUpdate(
  { email: 'pune.neighbor@bartershelf.test' },
  { $set: { username: 'Pune Neighbor', role: 'individual_seller', isVerified: true, location: { latitude: 18.5204, longitude: 73.8567, localityName: 'Shivajinagar, Pune' } } },
  { upsert: true, new: true, setDefaultsOnInsert: true },
);

const listings = [
  { title: 'Casio Scientific Calculator', category: 'Electronics', conditionType: 'second_hand', price: 850, area: 'Shivajinagar', latitude: 18.5308, longitude: 73.8475, image: 'https://images.unsplash.com/photo-1587145820266-a5951ee6f620?auto=format&fit=crop&w=1000&q=85', description: 'Fully working scientific calculator, ideal for engineering coursework.' },
  { title: 'Engineering Mathematics Textbook Set', category: 'Books', conditionType: 'second_hand', price: 600, area: 'Kothrud', latitude: 18.5074, longitude: 73.8077, image: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&w=1000&q=85', description: 'Two useful first and second year engineering mathematics books.' },
  { title: 'Study Chair with Adjustable Height', category: 'Furniture', conditionType: 'second_hand', price: 1400, area: 'Baner', latitude: 18.5590, longitude: 73.7868, image: 'https://images.unsplash.com/photo-1503602642458-232111445657?auto=format&fit=crop&w=1000&q=85', description: 'Comfortable desk chair with a clean seat and working height adjustment.' },
  { title: 'Over-Ear Studio Headphones', category: 'Electronics', conditionType: 'second_hand', price: 1250, area: 'Aundh', latitude: 18.5580, longitude: 73.8070, image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1000&q=85', description: 'Clear sound and soft ear pads. Welcome to test before pickup.' },
  { title: 'City Cycling Helmet and Lock', category: 'Sports', conditionType: 'second_hand', price: 950, area: 'Viman Nagar', latitude: 18.5679, longitude: 73.9143, image: 'https://images.unsplash.com/photo-1485965120184-e220f721d03e?auto=format&fit=crop&w=1000&q=85', description: 'Everyday cycling safety kit with adjustable helmet and cable lock.' },
];

for (const item of listings) {
  const { image, area, latitude, longitude, ...fields } = item;
  await Listing.findOneAndUpdate(
    { ownerId: seller._id, title: item.title },
    { $set: { ...fields, ownerId: seller._id, transactionTypes: ['sell', 'swap'], images: [image], status: 'active', location: { type: 'Point', coordinates: [longitude, latitude] }, localityName: `${area}, Pune` } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

console.info(`Seeded ${listings.length} Pune neighborhood listings for ${seller.username}.`);
await mongoose.disconnect();
