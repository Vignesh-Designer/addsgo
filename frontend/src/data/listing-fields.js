const field = (key, label, options = {}) => ({
  key,
  label,
  type: 'text',
  ...options,
});

const selectField = (key, label, options, extra = {}) =>
  field(key, label, { type: 'select', options, ...extra });

const condition = selectField('condition', 'Condition', [
  'New',
  'Like New',
  'Excellent',
  'Good',
  'Fair',
], { required: true });

const commonProductFields = [condition, field('brand', 'Brand')];

const motorVehicleFields = [
  field('make', 'Make', { required: true, placeholder: 'e.g. Maruti Suzuki' }),
  field('model', 'Model', { required: true, placeholder: 'e.g. Swift VXi' }),
  field('year', 'Year', { type: 'number', min: 1900, max: new Date().getFullYear() + 1, required: true }),
  field('mileage', 'Kilometres driven', { type: 'number', min: 0, unit: 'km', required: true }),
  selectField('fuel_type', 'Fuel type', ['Petrol', 'Diesel', 'CNG', 'Electric', 'Hybrid']),
  selectField('transmission', 'Transmission', ['Manual', 'Automatic']),
  selectField('ownership', 'Number of previous owners', ['First owner', 'Second owner', 'Third owner', 'Fourth or more']),
  selectField('specs', 'Regional specifications', ['Indian', 'GCC', 'American', 'European', 'Other']),
  field('color', 'Color'),
  condition,
];

const propertyFields = [
  selectField('type', 'Property type', ['Apartment', 'House', 'Hotel Apartment', 'Residential Building', 'Bachelor Rooms', 'Residential', 'Commercial', 'Multiple Units']),
  field('bedrooms', 'Bedrooms', { type: 'number', min: 0, required: true }),
  field('bathrooms', 'Bathrooms', { type: 'number', min: 0, required: true }),
  field('size', 'Built-up area', { type: 'number', min: 0, unit: 'sq ft', required: true }),
  selectField('furnishing', 'Furnishing', ['Furnished', 'Semi-furnished', 'Unfurnished']),
];

const jobFields = [
  selectField('job_type', 'Employment type', ['Full-Time', 'Part-Time', 'Contract', 'Internship']),
  field('experience', 'Experience required', { placeholder: 'e.g. 2–3 years' }),
  field('company', 'Company / employer', { required: true }),
  selectField('work_mode', 'Work arrangement', ['On-site', 'Hybrid', 'Remote']),
  field('skills', 'Key skills', { placeholder: 'Add the main skills required for this role' }),
  field('education', 'Education / qualification'),
];

const classifiedFields = {
  'classifieds-phones': [
    ...commonProductFields,
    field('model', 'Model'),
    selectField('storage', 'Storage capacity', ['32 GB', '64 GB', '128 GB', '256 GB', '512 GB', '1 TB']),
    field('color', 'Color'),
  ],
  'classifieds-electronics': [...commonProductFields, field('model', 'Model'), field('warranty', 'Warranty')],
  'classifieds-computers': [
    ...commonProductFields,
    field('model', 'Model'),
    field('processor', 'Processor'),
    field('ram', 'RAM', { placeholder: 'e.g. 16 GB' }),
    field('storage', 'Storage', { placeholder: 'e.g. 512 GB SSD' }),
  ],
  'classifieds-business-industrial': [
    ...commonProductFields,
    field('equipment_type', 'Equipment type'),
    field('model', 'Model'),
    field('capacity', 'Capacity'),
  ],
  'classifieds-home-appliances': [...commonProductFields, field('appliance_type', 'Appliance type'), field('model', 'Model')],
  'classifieds-sports-equipment': [...commonProductFields, field('sport_type', 'Sport / activity'), field('size', 'Size')],
  'classifieds-clothing-accessories': [...commonProductFields, field('item_type', 'Item type'), field('size', 'Size'), field('color', 'Color')],
  'classifieds-camera-imaging': [...commonProductFields, field('model', 'Model'), field('megapixels', 'Resolution', { type: 'number', min: 0, unit: 'MP' })],
  'classifieds-jewelry-watches': [...commonProductFields, field('item_type', 'Jewellery / watch type'), field('material', 'Material')],
  'classifieds-pets': [
    selectField('animal_type', 'Animal', ['Dog', 'Cat', 'Bird', 'Fish', 'Small animal', 'Other']),
    field('breed', 'Breed'),
    field('age', 'Age', { placeholder: 'e.g. 8 months' }),
    selectField('gender', 'Gender', ['Male', 'Female', 'Unknown']),
    selectField('vaccinated', 'Vaccination status', ['Vaccinated', 'Not vaccinated', 'Not known']),
  ],
  'classifieds-musical-instruments': [...commonProductFields, field('instrument_type', 'Instrument type'), field('model', 'Model')],
  'classifieds-gaming': [...commonProductFields, field('platform', 'Platform'), field('model', 'Model')],
  'classifieds-baby-items': [...commonProductFields, field('item_type', 'Item type'), field('age_range', 'Suitable age')],
  'classifieds-toys': [...commonProductFields, field('toy_type', 'Toy type'), field('age_range', 'Suitable age')],
  'classifieds-books': [condition, field('author', 'Author'), field('language', 'Language'), field('edition', 'Edition')],
  'classifieds-music': [condition, field('artist', 'Artist / performer'), field('format', 'Format')],
  'classifieds-dvd-movies': [condition, field('title', 'Movie / title'), field('format', 'Format'), field('genre', 'Genre')],
  'classifieds-furniture': [...commonProductFields, field('furniture_type', 'Furniture type'), field('material', 'Material'), field('color', 'Color')],
};

const agricultureFields = [
  field('make', 'Manufacturer / brand'),
  field('model', 'Model'),
  field('year', 'Year', { type: 'number', min: 1900, max: new Date().getFullYear() + 1 }),
  field('engine_power', 'Engine power', { placeholder: 'e.g. 45 HP' }),
  field('hours_used', 'Hours used', { type: 'number', min: 0, unit: 'hours' }),
  field('capacity', 'Working capacity'),
  condition,
];

const roomFields = [
  selectField('room_type', 'Room arrangement', ['Private room', 'Shared room', 'Bed space', 'Room with partition'], { required: true }),
  field('bedrooms', 'Bedrooms', { type: 'number', min: 0 }),
  field('bathrooms', 'Bathrooms', { type: 'number', min: 0 }),
  field('size', 'Room area', { type: 'number', min: 0, unit: 'sq ft' }),
  selectField('furnishing', 'Furnishing', ['Furnished', 'Semi-furnished', 'Unfurnished']),
  selectField('occupancy', 'Preferred occupancy', ['Single', 'Two people', 'Family', 'Any']),
];

export function getListingFields(parentSlug, subcategorySlug, categorySlug) {
  const selectedSlug = categorySlug || subcategorySlug;

  if (parentSlug === 'community' || !selectedSlug || selectedSlug === 'motors') return [];

  if (['property-for-sale', 'property-for-rent', 'rooms-for-rent'].includes(parentSlug)) {
    if (selectedSlug.includes('land')) {
      return [
        field('size', 'Land area', { type: 'number', min: 0 }),
        selectField('area_unit', 'Area unit', ['sq ft', 'sq yd', 'acre', 'hectare']),
        selectField('land_type', 'Land type', ['Residential', 'Commercial', 'Agricultural', 'Industrial']),
        field('facing', 'Road facing / direction'),
      ];
    }

    if (selectedSlug.includes('commercial')) {
      return [
        selectField('commercial_type', 'Commercial property type', ['Office', 'Shop / retail', 'Showroom', 'Warehouse', 'Industrial space', 'Other']),
        field('size', 'Built-up area', { type: 'number', min: 0, unit: 'sq ft', required: true }),
        field('floor', 'Floor / level'),
        selectField('furnishing', 'Furnishing', ['Furnished', 'Semi-furnished', 'Unfurnished']),
        ...(parentSlug === 'property-for-sale'
          ? []
          : [field('lease_duration', 'Minimum lease period', { placeholder: 'e.g. 11 months' })]),
      ];
    }

    if (selectedSlug.includes('daily-rent')) {
      return [
        ...propertyFields,
        field('max_guests', 'Maximum guests', { type: 'number', min: 1 }),
        field('minimum_stay', 'Minimum stay', { placeholder: 'e.g. 2 nights' }),
      ];
    }

    if (selectedSlug.includes('multiple-units')) {
      return [
        ...propertyFields,
        field('unit_count', 'Number of units', { type: 'number', min: 1, required: true }),
      ];
    }

    const fields = [
      ...(parentSlug === 'rooms-for-rent' || selectedSlug.includes('room') || selectedSlug.includes('bed-space')
        ? roomFields
        : propertyFields),
    ].map((item) => ({
      ...item,
      ...(item.options ? { options: [...item.options] } : {}),
    }));

    if (parentSlug === 'property-for-rent' || parentSlug === 'rooms-for-rent' || selectedSlug.includes('rent')) {
      fields.push(field('lease_duration', 'Minimum lease period', { placeholder: 'e.g. 11 months' }));
      fields.push(field('security_deposit', 'Security deposit (INR)', { type: 'number', min: 0 }));
    }
    if (selectedSlug.includes('attached-bathroom')) fields.push(field('bathroom_details', 'Bathroom details'));
    if (selectedSlug.includes('balcony')) fields.push(field('balcony_details', 'Balcony details'));
    if (selectedSlug.includes('kitchen')) fields.push(field('kitchen_details', 'Kitchen details'));
    if (selectedSlug.includes('bed-space')) {
      const roomType = fields.find((item) => item.key === 'room_type');
      if (roomType) roomType.options = ['Bed space'];
    }
    if (selectedSlug.includes('private-room')) {
      const roomType = fields.find((item) => item.key === 'room_type');
      if (roomType) roomType.options = ['Private room'];
    }
    if (selectedSlug.includes('partition')) {
      const roomType = fields.find((item) => item.key === 'room_type');
      if (roomType) roomType.options = ['Room with partition'];
    }
    return fields;
  }

  if (parentSlug === 'jobs') {
    const fields = [...jobFields];
    if (selectedSlug === 'jobs-it' || selectedSlug === 'jobs-engineering' || selectedSlug === 'jobs-design') {
      fields.push(field('portfolio', 'Portfolio / work sample link'));
    }
    if (selectedSlug === 'jobs-education' || selectedSlug === 'jobs-medical-healthcare') {
      fields.push(field('certification', 'Required certification / licence'));
    }
    return fields;
  }

  if (parentSlug === 'classifieds') {
    if (selectedSlug === 'classifieds-agriculture-items') return [...agricultureFields];
    if (selectedSlug === 'motor-accessories') {
      return [
        ...commonProductFields,
        field('item_type', 'Part / accessory type'),
        field('fits', 'Compatible make / model'),
        field('color', 'Color'),
      ];
    }
    if (['cars', 'motors-new-cars', 'motors-rental-cars', 'motorcycles', 'motors-heavy-vehicles', 'motors-boats'].includes(selectedSlug)) {
      return motorVehicleFields;
    }
    return classifiedFields[selectedSlug] || [...commonProductFields, field('item_type', 'Item type'), field('model', 'Model'), field('color', 'Color')];
  }

  if (parentSlug === 'agriculture-items') {
    const fields = [...agricultureFields];
    if (selectedSlug.includes('tractor')) fields.splice(4, 0, field('drive_type', 'Drive type', { placeholder: 'e.g. 2WD or 4WD' }));
    if (selectedSlug.includes('pump') || selectedSlug.includes('sprinkler') || selectedSlug.includes('irrigation')) {
      fields.push(field('flow_rate', 'Flow rate / coverage'));
    }
    return fields;
  }

  return [condition];
}

export function getListingContent(parentSlug, categorySlug, subcategorySlug, categoryName) {
  if (parentSlug === 'community') {
    const serviceExamples = {
      'community-auto-services': 'e.g. Car mechanic, tyre service, roadside assistance',
      'community-consultancy-services': 'e.g. Tax consultant, business advisor',
      'community-domestic-services': 'e.g. Home cleaning, cook, childcare',
      'community-event-entertainment': 'e.g. Wedding photographer, event host',
      'community-freelancers': 'e.g. Freelance designer, content writer',
      'community-health-wellbeing-services': 'e.g. Physiotherapist, yoga instructor',
      'community-home-maintenance': 'e.g. Electrician, plumber, appliance repair',
      'community-movers-removals': 'e.g. Local home shifting and packing',
      'community-restoration-repairs': 'e.g. Phone repair, furniture restoration',
      'community-tutors-classes': 'e.g. Maths tutor, spoken English classes',
      'community-web-computer-services': 'e.g. Website development, laptop repair',
    };
    return {
      titlePlaceholder: 'Describe the service you provide',
      descriptionPlaceholder: 'Share your experience, how you work, and what customers can expect.',
      priceLabel: 'Starting Service Charge (INR)',
      servicePlaceholder: serviceExamples[subcategorySlug] || 'e.g. Describe the service you provide',
      specialityPlaceholder: 'e.g. Your main skill, subject, or area of expertise',
    };
  }
  if (parentSlug === 'jobs') {
    return {
      titlePlaceholder: 'e.g. Experienced Accountant – Full-Time',
      descriptionPlaceholder: 'Describe the role, responsibilities, benefits, and how to apply.',
      priceLabel: 'Salary Range (INR/month)',
    };
  }
  if (['property-for-sale', 'property-for-rent', 'rooms-for-rent'].includes(parentSlug)) {
    return {
      titlePlaceholder: 'e.g. Furnished 2 BHK apartment near city centre',
      descriptionPlaceholder: 'Describe the property, facilities, nearby places, and viewing arrangements.',
      priceLabel: categorySlug.includes('daily-rent') ? 'Daily Rent (INR)' : parentSlug === 'property-for-sale' ? 'Asking Price (INR)' : 'Monthly Rent (INR)',
    };
  }
  if (parentSlug === 'agriculture-items') {
    return {
      titlePlaceholder: categoryName
        ? `e.g. ${categoryName} in good working condition`
        : 'e.g. Tractor in good working condition',
      descriptionPlaceholder: 'Include the equipment condition, specifications, included accessories, and usage history.',
      priceLabel: 'Price (INR)',
    };
  }
  if (
    parentSlug === 'classifieds' &&
    ['cars', 'motors-new-cars', 'motors-rental-cars', 'motorcycles', 'motors-heavy-vehicles', 'motors-boats'].includes(categorySlug)
  ) {
    return {
      titlePlaceholder: 'e.g. Toyota Innova Crysta 2021 – single owner',
      descriptionPlaceholder: 'Include condition, service history, ownership, features, and inspection details.',
      priceLabel: 'Price (INR)',
    };
  }
  const classifiedContent = {
    'classifieds-phones': ['e.g. Samsung Galaxy S24 Ultra 256 GB', 'Mention storage, condition, accessories, and warranty details.'],
    'classifieds-electronics': ['e.g. Sony 55-inch 4K Smart TV', 'Include model, features, age, and included accessories.'],
    'classifieds-computers': ['e.g. Dell laptop, Core i7, 16 GB RAM', 'Include processor, memory, storage, age, and accessories.'],
    'classifieds-business-industrial': ['e.g. Commercial dough mixer, 20 L', 'Describe capacity, operating condition, service history, and included parts.'],
    'classifieds-home-appliances': ['e.g. LG frost-free double-door refrigerator', 'Include appliance type, capacity, age, energy rating, and condition.'],
    'classifieds-sports-equipment': ['e.g. Decathlon road bicycle, size M', 'Mention sport, size, condition, and included accessories.'],
    'classifieds-clothing-accessories': ['e.g. Leather jacket, size L', 'Include size, material, fit, condition, and color.'],
    'classifieds-camera-imaging': ['e.g. Canon EOS R50 with 18–45 mm lens', 'Mention resolution, shutter count if known, included lenses, and condition.'],
    'classifieds-jewelry-watches': ['e.g. Stainless steel automatic wristwatch', 'Describe material, size, authenticity, and any box or certificate.'],
    'classifieds-pets': ['e.g. Vaccinated Labrador puppy, 3 months', 'Include breed, age, health and vaccination details, and care requirements.'],
    'classifieds-musical-instruments': ['e.g. Yamaha acoustic guitar with case', 'Include instrument type, brand, condition, and accessories.'],
    'classifieds-gaming': ['e.g. PlayStation 5 with two controllers', 'Mention platform, included games/accessories, and condition.'],
    'classifieds-baby-items': ['e.g. Convertible baby stroller, suitable from birth', 'Include suitable age, safety features, condition, and included parts.'],
    'classifieds-toys': ['e.g. Wooden building blocks set', 'Mention suitable age, contents, and any missing pieces.'],
    'classifieds-books': ['e.g. NCERT Class 10 mathematics textbook', 'Include author, edition, language, and any notes or wear.'],
    'classifieds-music': ['e.g. Collection of classic Hindi vinyl records', 'Mention artist, format, quantity, and playback condition.'],
    'classifieds-dvd-movies': ['e.g. Complete movie collection on Blu-ray', 'Include format, language, genre, and disc condition.'],
    'classifieds-furniture': ['e.g. Solid teakwood dining table with six chairs', 'Include dimensions, material, condition, and delivery or pickup details.'],
  };
  if (parentSlug === 'classifieds' && classifiedContent[categorySlug]) {
    const [titlePlaceholder, descriptionPlaceholder] = classifiedContent[categorySlug];
    return { titlePlaceholder, descriptionPlaceholder, priceLabel: 'Price (INR)' };
  }
  return {
    titlePlaceholder: 'e.g. Brand, model, and item condition',
    descriptionPlaceholder: 'Describe the item, its condition, key features, and what is included.',
    priceLabel: 'Price (INR)',
  };
}
