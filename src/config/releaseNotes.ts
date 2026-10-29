// Defines the What's New payload; changing the id causes clients to show the release dialog once.
export const CURRENT_RELEASE = {
  id: '2026-10-29-ai-chat-safety-and-history-1',
  title: "What's New",
  subtitle: 'New AI trip planner for smarter itinerary planning',
  highlights: [
    'Use the new AI trip planner to get itinerary ideas and practical travel guidance.',
    'Resume saved AI planning chats from a compact dropdown.',
    'Keep AI replies limited to trip planning and block unsafe or adult-rated requests before Gemini.',
    'Review minimal safety-report metadata for blocked requests without storing prompt text.',
    'Read longer AI replies clearly and collapse them when needed.',
  ],
  sections: [
    { title: 'New AI Trip Planner', items: [
      'Chat with AI for destinations, itineraries, activities, timing and practical travel logistics.',
      'Open the trip-specific AI planner directly from the Trip Dashboard or Itinerary section.',
      'Open a separate Home AI planner for planning a future trip before creating its trip workspace.',
      'Resume saved AI chats or start a separate new chat.',
      'Ask about destinations, itineraries, activities, timing and practical travel logistics.',
      'Unsafe, sexual, abusive, exploitative and adult-rated requests are refused and reported for safety review.',
      'Long replies show headings, bullets and paragraphs and can be collapsed.',
    ] },
    { title: 'Easier Shared Expenses', items: [
      'Enter custom amounts only for the people sharing an expense.',
      'Enter percentages only for the people sharing an expense.',
      'Save when custom amounts total the expense or percentages total 100%.',
      'Avoid duplicate expenses when Save is tapped more than once.',
    ] },
    { title: 'More Reliable Trip Updates', items: [
      'Trip changes save more reliably after quick repeated taps.',
      'Expenses, payments, plans, documents, media details, and profile changes update more smoothly.',
      'Upload and delete actions are less likely to create duplicate records.',
    ] },
    { title: 'Smoother App Updates', items: [
      'Keep your sign-in session when the app refreshes after an update.',
    ] },
    { title: 'Trip-only Participants', items: [
      'Add dummy participants with a username from Trip Participants.',
      'Use dummy participants in shared expenses, payments, and settlement calculations.',
      'Merge a dummy participant into a real trip member; existing financial records are reassigned.',
      'Manage dummy participants with a guided dialog and real trip-member dropdown.',
    ] },
    { title: 'Clearer Finance Summaries', items: [
      'Home dashboard balances now reflect the complete expense and payment history for each trip.',
      'Finance summaries show the correct person-specific amount you owe or should receive.',
      'Use Pay now when you owe someone, or Remind and Mark paid when someone owes you.',
      'Finance summary cards are easier to read in dark mode.',
    ] },
    { title: 'Simpler Mobile Trip Navigation', items: [
      'Use a mobile bottom navigation designed for easier thumb access.',
      'Open Plan and More to find grouped trip sections without loading a section unexpectedly.',
      'See only the selected trip section after choosing a submenu.',
      'Use the Home icon in Trip Details to return to your dashboard quickly.',
    ] },
    { title: 'Trip Attention Badges', items: [
      'See unpaid settlement counts in Finances.',
      'See unread recent chat, incomplete checklist, and open decision counts in More.',
      'Counts update live for the current trip.',
    ] },
    { title: 'Profile Account Menu', items: [
      'Open Account, Notifications, Settlement payment details, and Account and privacy from your profile photo.',
      'Open only the selected Profile section from the account menu.',
      'Sign out directly from the account menu.',
    ] },
    { title: 'Faster Expense Updates', items: [
      'See new and edited expenses in the trip immediately after saving.',
      'Keep live Firestore updates synchronized in the background.',
    ] },
    { title: 'Clearer Trip Dashboard', items: [
      'See contextual next-action cards for itinerary, checklist, documents, and decisions.',
      'Open the relevant trip section directly from each recommended action.',
      'See active-trip, expense, balance, and settlement status at a glance.',
      'Open a trip directly from its card with a clearer status label.',
    ] },
    { title: 'Improved Empty States', items: [
      'Get clearer guidance when Finances, Media, Itinerary, Locations, or Checklist are empty.',
      'Use first-step actions such as Add expense, Upload media, Share location, and Add activity.',
      'See more helpful explanations of what each trip tool is for.',
    ] },
    { title: 'Trip Assistant', items: [
      'Ask how much you owe or should receive.',
      'See who paid the most and who paid for what.',
      'Check total trip cost, approximate share, biggest expense, and highest spending category.',
      'Find the next itinerary activity, pending decisions, and incomplete checklist items.',
      'Review trip members, documents, your expenses, payments, and recent changes.',
      'Open the related Finances, Itinerary, or Checklist section directly from an answer.',
    ] },
    { title: 'Clearer Trip Details', items: [
      'Member names now appear consistently across trip details whenever profile information is available.',
      'Finance and dashboard answers use clearer formatting, line breaks, totals, and progress indicators.',
    ] },
    { title: 'Payment Reminders', items: [
      'Send a reminder directly from an unpaid settlement.',
      'Receive automatic reminders while a balance remains unpaid.',
      'Turn automatic payment reminders on or off from your Profile settings.',
      'Reminders stop when the balance is settled.',
    ] },
    { title: 'Dashboard and Planning', items: [
      'See upcoming itinerary activities with their time and location.',
      'Track settlements, group decisions, checklist progress, and emergency-pack readiness.',
      'Use Dashboard, Plan, Finances, Files, Updates, and Trip Info sections.',
      'Find itinerary, planner, checklist, and decisions together under Plan.',
    ] },
    { title: 'Media and Search', items: [
      'Media shows uploader names instead of email addresses.',
      'Filter media by type, uploader, dates, file size, or favorites.',
      'Search trips, chat, documents, finances, planner, media, itinerary, and checklist items.',
      'Open the relevant trip section directly from search results.',
    ] },
  ],
};
