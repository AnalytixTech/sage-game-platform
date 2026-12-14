/**
 * Ready-made question packs a host can pick instead of the default world bank.
 *
 * IMPORTANT: as with the default bank, which questions a seed selects depends on these lists. Any
 * edit (add, remove, reorder, reword) changes puzzles for existing seeds, so it must ship with a
 * rulesVersion bump in rules.ts. Add new questions at the end of a pack.
 *
 * Row format: [category, difficulty, question, correct answer, wrong answer x3]
 */
import type { BankQuestion, QuizDifficulty } from './bank';

type Row = [string, QuizDifficulty, string, string, string, string, string];

const AFRICA: Row[] = [
  ['geography', 'easy', 'Which is the largest country in Africa by area?', 'Algeria', 'Nigeria', 'Democratic Republic of the Congo', 'Sudan'],
  ['geography', 'easy', 'Which is the longest river in Africa?', 'The Nile', 'The Congo', 'The Niger', 'The Zambezi'],
  ['geography', 'easy', 'Which is the largest hot desert in the world?', 'The Sahara', 'The Kalahari', 'The Namib', 'The Gobi'],
  ['geography', 'easy', 'What is the capital of Kenya?', 'Nairobi', 'Mombasa', 'Kampala', 'Dodoma'],
  ['geography', 'easy', 'What is the capital of Ghana?', 'Accra', 'Kumasi', 'Lomé', 'Tamale'],
  ['geography', 'easy', 'Which is the highest mountain in Africa?', 'Mount Kilimanjaro', 'Mount Kenya', 'Mount Stanley', 'Mount Cameroon'],
  ['geography', 'easy', 'Which African country has the most people?', 'Nigeria', 'Ethiopia', 'Egypt', 'Democratic Republic of the Congo'],
  ['history', 'easy', 'In which country are the Pyramids of Giza?', 'Egypt', 'Sudan', 'Libya', 'Morocco'],
  ['nature', 'easy', 'Which African animal is the tallest in the world?', 'Giraffe', 'Elephant', 'Ostrich', 'Camel'],
  ['geography', 'easy', "Which ocean lies off Africa's east coast?", 'Indian Ocean', 'Atlantic Ocean', 'Pacific Ocean', 'Southern Ocean'],
  ['sport', 'easy', 'Which country hosted the first FIFA World Cup in Africa, in 2010?', 'South Africa', 'Egypt', 'Morocco', 'Nigeria'],
  ['geography', 'easy', 'Which large lake do Uganda, Kenya and Tanzania share?', 'Lake Victoria', 'Lake Tanganyika', 'Lake Malawi', 'Lake Chad'],

  ['history', 'medium', 'Which country did Kwame Nkrumah lead to independence in 1957?', 'Ghana', 'Nigeria', 'Kenya', 'Senegal'],
  ['history', 'medium', "Who became South Africa's first democratically elected president in 1994?", 'Nelson Mandela', 'Thabo Mbeki', 'Desmond Tutu', 'F. W. de Klerk'],
  ['history', 'medium', 'Which country defeated Italy at the Battle of Adwa in 1896?', 'Ethiopia', 'Liberia', 'Eritrea', 'Somalia'],
  ['culture', 'medium', 'What is the currency of Kenya called?', 'Shilling', 'Rand', 'Cedi', 'Naira'],
  ['history', 'medium', 'In which city is the headquarters of the African Union?', 'Addis Ababa', 'Nairobi', 'Abuja', 'Johannesburg'],
  ['geography', 'medium', 'Which waterfall on the Zambezi is known locally as Mosi-oa-Tunya?', 'Victoria Falls', 'Murchison Falls', 'Blue Nile Falls', 'Kalambo Falls'],
  ['culture', 'medium', 'What is the official language of Mozambique?', 'Portuguese', 'French', 'English', 'Swahili'],
  ['geography', 'medium', 'What is the capital of Morocco?', 'Rabat', 'Casablanca', 'Marrakesh', 'Fez'],
  ['nature', 'medium', "Which island country off Africa's south-east coast is home to lemurs?", 'Madagascar', 'Mauritius', 'Seychelles', 'Comoros'],
  ['culture', 'medium', 'Which language is an official language of both Kenya and Tanzania?', 'Swahili', 'Amharic', 'Zulu', 'Hausa'],
  ['history', 'medium', 'In which country is the historic city of Timbuktu?', 'Mali', 'Niger', 'Mauritania', 'Senegal'],
  ['geography', 'medium', 'The Kalahari Desert covers much of which country?', 'Botswana', 'Kenya', 'Ghana', 'Libya'],

  ['history', 'hard', 'Mansa Musa, famous for his pilgrimage to Mecca in 1324, ruled which empire?', 'The Mali Empire', 'The Songhai Empire', 'The Ghana Empire', 'The Kanem-Bornu Empire'],
  ['history', 'hard', 'Which South African archbishop won the Nobel Peace Prize in 1984?', 'Desmond Tutu', 'Nelson Mandela', 'Albert Luthuli', 'Steve Biko'],
  ['history', 'hard', 'Which Kenyan environmentalist won the Nobel Peace Prize in 2004?', 'Wangari Maathai', 'Ellen Johnson Sirleaf', 'Leymah Gbowee', 'Graça Machel'],
  ['history', 'hard', 'Who became the first woman elected head of state in Africa, taking office in 2006?', 'Ellen Johnson Sirleaf', 'Joyce Banda', 'Sahle-Work Zewde', 'Ameenah Gurib-Fakim'],
  ['geography', 'hard', 'Which country has three capital cities?', 'South Africa', 'Nigeria', 'Egypt', 'Kenya'],
  ['geography', 'hard', 'Lake Assal, the lowest point in Africa, is in which country?', 'Djibouti', 'Eritrea', 'Egypt', 'Ethiopia'],
  ['geography', 'hard', 'Which is the deepest lake in Africa?', 'Lake Tanganyika', 'Lake Victoria', 'Lake Malawi', 'Lake Chad'],
  ['history', 'hard', 'Which country was once called Upper Volta?', 'Burkina Faso', 'Mali', 'Niger', 'Benin'],
  ['history', 'hard', 'Which country was once called Dahomey?', 'Benin', 'Togo', 'Burkina Faso', 'Ghana'],
  ['sport', 'hard', 'Which Ethiopian runner won the 1960 Olympic marathon barefoot?', 'Abebe Bikila', 'Haile Gebrselassie', 'Kenenisa Bekele', 'Miruts Yifter'],
  ['culture', 'hard', 'What does the Swahili word "safari" mean?', 'Journey', 'Animal', 'Forest', 'Hunt'],
  ['sport', 'hard', 'Which country won the first Africa Cup of Nations, in 1957?', 'Egypt', 'Ethiopia', 'Sudan', 'Ghana'],
];

const NIGERIA: Row[] = [
  ['geography', 'easy', 'What is the capital of Nigeria?', 'Abuja', 'Lagos', 'Kano', 'Ibadan'],
  ['history', 'easy', 'In which year did Nigeria become independent?', '1960', '1963', '1957', '1970'],
  ['culture', 'easy', "What is Nigeria's currency called?", 'Naira', 'Cedi', 'Shilling', 'Rand'],
  ['culture', 'easy', 'What are the colours of the Nigerian flag?', 'Green and white', 'Green, white and red', 'Green and yellow', 'Red and black'],
  ['geography', 'easy', "Which is Nigeria's largest city by population?", 'Lagos', 'Kano', 'Abuja', 'Ibadan'],
  ['geography', 'easy', 'Which two rivers meet at Lokoja?', 'The Niger and the Benue', 'The Niger and the Ogun', 'The Benue and the Cross', 'The Niger and the Kaduna'],
  ['sport', 'easy', "What is the nickname of Nigeria's men's national football team?", 'Super Eagles', 'Black Stars', 'Indomitable Lions', 'Bafana Bafana'],
  ['culture', 'easy', 'Which of these is a rice dish?', 'Jollof rice', 'Egusi soup', 'Moi moi', 'Suya'],
  ['geography', 'easy', 'How many states does Nigeria have?', '36', '30', '32', '38'],
  ['culture', 'easy', 'Which language is most widely spoken in northern Nigeria?', 'Hausa', 'Yoruba', 'Igbo', 'Efik'],
  ['culture', 'easy', "What is Nigeria's film industry popularly called?", 'Nollywood', 'Bollywood', 'Hollywood', 'Riverwood'],
  ['culture', 'easy', 'What is the spicy grilled meat on skewers sold at Nigerian roadside stands called?', 'Suya', 'Akara', 'Egusi', 'Jollof'],

  ['history', 'medium', "Who was Nigeria's first Prime Minister?", 'Abubakar Tafawa Balewa', 'Nnamdi Azikiwe', 'Obafemi Awolowo', 'Ahmadu Bello'],
  ['history', 'medium', "Who was Nigeria's first President?", 'Nnamdi Azikiwe', 'Abubakar Tafawa Balewa', 'Olusegun Obasanjo', 'Yakubu Gowon'],
  ['history', 'medium', 'In which year did the federal capital move from Lagos to Abuja?', '1991', '1976', '1999', '1985'],
  ['culture', 'medium', 'Which Nigerian author wrote "Things Fall Apart"?', 'Chinua Achebe', 'Wole Soyinka', 'Ben Okri', 'Cyprian Ekwensi'],
  ['geography', 'medium', 'Which Nigerian state is known as the "Centre of Excellence"?', 'Lagos', 'Oyo', 'Rivers', 'Kano'],
  ['geography', 'medium', "Which body of water does Nigeria's coast face?", 'The Gulf of Guinea', 'The Red Sea', 'The Mediterranean Sea', 'The Indian Ocean'],
  ['history', 'medium', 'In which city is the historic Kurmi Market?', 'Kano', 'Kaduna', 'Sokoto', 'Zaria'],
  ['culture', 'medium', 'The Osun-Osogbo Sacred Grove, a UNESCO World Heritage Site, is in which state?', 'Osun', 'Ogun', 'Oyo', 'Ondo'],
  ['geography', 'medium', 'Which city, known for its cool weather, is the capital of Plateau State?', 'Jos', 'Bauchi', 'Makurdi', 'Lafia'],
  ['culture', 'medium', 'The Argungu festival in Kebbi State is best known for what?', 'Fishing', 'Horse racing', 'Wrestling', 'Masquerades'],
  ['history', 'medium', "What is Nigeria's national motto?", 'Unity and Faith, Peace and Progress', 'Unity and Strength', 'One Nation, One Destiny', 'Peace and Prosperity'],
  ['culture', 'medium', 'Which Nigerian musician is known as the "African Giant"?', 'Burna Boy', 'Wizkid', 'Davido', 'Olamide'],

  ['history', 'hard', 'Who designed the Nigerian flag?', 'Michael Taiwo Akinkunmi', 'Nnamdi Azikiwe', 'Herbert Macaulay', 'Ben Enwonwu'],
  ['history', 'hard', 'In which year did Nigeria become a republic?', '1963', '1960', '1966', '1979'],
  ['history', 'hard', 'Which national anthem did Nigeria bring back in May 2024?', 'Nigeria, We Hail Thee', 'Arise, O Compatriots', 'Unity and Faith', 'Great Nation, Rise'],
  ['history', 'hard', 'Which ancient culture is known for terracotta sculptures more than 2,000 years old?', 'Nok', 'Ife', 'Benin', 'Igbo-Ukwu'],
  ['history', 'hard', 'The Benin Bronzes come from which historic kingdom?', 'The Kingdom of Benin', 'The Oyo Empire', 'Kanem-Bornu', 'The Sokoto Caliphate'],
  ['history', 'hard', 'Who founded the Sokoto Caliphate in the early 1800s?', 'Usman dan Fodio', 'Ahmadu Bello', 'Muhammad Bello', 'Idris Alooma'],
  ['geography', 'hard', 'What is the highest point in Nigeria?', 'Chappal Waddi', 'Obudu Plateau', 'Shere Hills', 'Idanre Hills'],
  ['geography', 'hard', 'Which lake was formed by building a dam on the Niger in the 1960s?', 'Kainji Lake', 'Lake Chad', 'Oguta Lake', 'Jabi Lake'],
  ['sport', 'hard', 'In which year did Nigeria win the Olympic gold medal in football?', '1996', '2000', '1992', '2008'],
  ['history', 'hard', "Who led the Abeokuta Women's Union protests of the 1940s?", 'Funmilayo Ransome-Kuti', 'Margaret Ekpo', 'Gambo Sawaba', 'Queen Amina'],
  ['geography', 'hard', 'Which oil-producing region of southern Nigeria is crossed by many creeks and rivers?', 'The Niger Delta', 'The Jos Plateau', 'The Mambilla Plateau', 'The Sahel'],
  ['history', 'hard', 'Queen Amina was a warrior queen of which city-state?', 'Zazzau (Zaria)', 'Kano', 'Katsina', 'Daura'],
];

function toBank(prefix: string, rows: Row[]): readonly BankQuestion[] {
  return rows.map(([category, difficulty, question, answer, ...wrong], i) => ({
    id: `${prefix}_${String(i + 1).padStart(3, '0')}`,
    category,
    difficulty,
    question,
    answer,
    wrong,
  }));
}

export type QuizPackId = 'africa' | 'nigeria';

export interface QuizPack {
  id: QuizPackId;
  name: string;
  questions: readonly BankQuestion[];
}

/** The ready-made packs, picked with config.pack. 'world' (the default) is the default bank. */
export const QUIZ_PACKS: Readonly<Record<QuizPackId, QuizPack>> = {
  africa: { id: 'africa', name: 'Africa', questions: toBank('africa', AFRICA) },
  nigeria: { id: 'nigeria', name: 'Nigeria', questions: toBank('nigeria', NIGERIA) },
};
