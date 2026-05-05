import React, { useState, useEffect, useCallback, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  StatusBar,
  ActivityIndicator,
  Alert,
  Platform,
  FlatList,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as MediaLibrary from 'expo-media-library';
import * as Linking from 'expo-linking';
import { LinearGradient } from 'expo-linear-gradient';
import DateTimePicker from '@react-native-community/datetimepicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { updateDocument, uploadImageNew, getDocumentById } from '../../../../../../firebase/firebaseService';
import { AuthContext } from '../../../../../Contexts/AuthProvider';

const ProfileProprio = ({ navigation, route }) => {
  const { docId } = route.params || {};
  const { user, userConnect } = useContext(AuthContext);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [profilePic, setProfilePic] = useState(null);
  const [cniRecto, setCniRecto] = useState(null);
  const [cniVerso, setCniVerso] = useState(null);
  const [address, setAddress] = useState('');
  const [cniCreationDate, setCniCreationDate] = useState(null);
  const [cniExpirationDate, setCniExpirationDate] = useState(null);
  const [cniNumber, setCniNumber] = useState('');
  const [userStatut, setUserStatut] = useState(null);
  const [showCreationPicker, setShowCreationPicker] = useState(false);
  const [showExpirationPicker, setShowExpirationPicker] = useState(false);
  const [galleryImages, setGalleryImages] = useState([]);
  const [showGalleryModal, setShowGalleryModal] = useState(false);
  const [imageSetter, setImageSetter] = useState(null);

  const formatDate = (date) => {
    if (!date) return '';
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  };

  useEffect(() => {
    if (!user?.uid) {
      setLoading(false);
      return;
    }

    const fetchUserData = async () => {
      try {
        await getDocumentById('Users', user?.uid, (res) => {
          if (res.success && res.data) {
            const data = res.data;
            setUserStatut(data.statut);
            if (data.statut === 0 || data.statut === 2) {
              setProfilePic(data.photoProfil || null);
              setCniRecto(data.cniRecto || null);
              setCniVerso(data.cniVerso || null);
              setAddress(data.addresse || '');
              setCniNumber(data.cniNumber || '');
              if (data.CNIDateDelivrer) {
                const [day, month, year] = data.CNIDateDelivrer.split('/');
                setCniCreationDate(new Date(year, month - 1, day));
              }
              if (data.cniExpirationDate) {
                const [day, month, year] = data.cniExpirationDate.split('/');
                setCniExpirationDate(new Date(year, month - 1, day));
              }
            }
          }
        });
      } catch (error) {
        console.error('Erreur lors de la récupération des données :', error);
      } finally {
        setLoading(false);
      }
    };

    fetchUserData();
  }, [docId, user?.uid]);

  const fetchGalleryImages = useCallback(async () => {
    const { status } = await MediaLibrary.requestPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Permission refusée',
        'Veuillez activer l’accès à la galerie dans les paramètres pour sélectionner une photo.',
        [
          { text: 'Annuler', style: 'cancel' },
          { text: 'Ouvrir les paramètres', onPress: () => Linking.openSettings() },
        ]
      );
      return false;
    }

    try {
      const { assets } = await MediaLibrary.getAssetsAsync({
        mediaType: ['photo'],
        first: 100, // Limite à 100 images pour éviter les performances lentes
        sortBy: MediaLibrary.SortBy.creationTime,
      });
      setGalleryImages(assets);
      return true;
    } catch (error) {
      console.error('Erreur lors de la récupération des images :', error);
      Alert.alert('Erreur', 'Impossible de charger les images de la galerie.');
      return false;
    }
  }, []);

  const resizeImage = async (uri) => {
    try {
      const manipulatedImage = await ImageManipulator.manipulateAsync(
        uri,
        [{ resize: { width: 400 } }],
        { compress: 0.5, format: ImageManipulator.SaveFormat.JPEG }
      );
      return manipulatedImage.uri;
    } catch (error) {
      console.error('Erreur lors du redimensionnement de l’image :', error);
      Alert.alert('Erreur', 'Impossible de traiter l’image. Veuillez réessayer.');
      return uri;
    }
  };

  const pickImage = useCallback(
    async (setImage) => {
      const cameraPermission = await ImagePicker.requestCameraPermissionsAsync();

      Alert.alert(
        'Ajouter une photo',
        'Choisissez une option pour ajouter votre photo.',
        [
          {
            text: 'Prendre une photo',
            onPress: async () => {
              if (cameraPermission.status === 'granted') {
                let result = await ImagePicker.launchCameraAsync({
                  mediaTypes: ImagePicker.MediaTypeOptions.Images,
                  allowsEditing: true,
                  aspect: [1, 1],
                  quality: 0.5,
                });

                if (!result.canceled) {
                  const resizedUri = await resizeImage(result.assets[0].uri);
                  setImage(resizedUri);
                }
              } else {
                Alert.alert(
                  'Permission caméra refusée',
                  'Veuillez activer la permission caméra dans les paramètres.',
                  [
                    { text: 'Annuler', style: 'cancel' },
                    { text: 'Ouvrir les paramètres', onPress: () => Linking.openSettings() },
                  ]
                );
              }
            },
          },
          {
            text: 'Choisir depuis la galerie',
            onPress: async () => {
              const hasPermission = await fetchGalleryImages();
              if (hasPermission) {
                setImageSetter(() => setImage);
                setShowGalleryModal(true);
              }
            },
          },
          { text: 'Annuler', style: 'cancel' },
        ]
      );
    },
    [fetchGalleryImages]
  );

  const selectImageFromGallery = async (uri) => {
    const resizedUri = await resizeImage(uri);
    imageSetter(resizedUri);
    setShowGalleryModal(false);
  };

  const saveProfile = useCallback(async () => {
    if (!profilePic || !cniRecto || !cniVerso || !address || !cniCreationDate || !cniExpirationDate || !cniNumber) {
      Alert.alert('Champs manquants', 'Veuillez remplir tous les champs obligatoires.');
      return;
    }

    const validateUri = async (uri, name) => {
      try {
        const response = await fetch(uri);
        if (!response.ok) throw new Error(`Réponse invalide pour ${name}`);
        return true;
      } catch (error) {
        console.error(`URI invalide pour ${name} :`, error);
        return false;
      }
    };

    const isProfilePicValid = await validateUri(profilePic, 'profilePic');
    const isCniRectoValid = await validateUri(cniRecto, 'cniRecto');
    const isCniVersoValid = await validateUri(cniVerso, 'cniVerso');

    if (!isProfilePicValid || !isCniRectoValid || !isCniVersoValid) {
      Alert.alert('Erreur', 'Une ou plusieurs images sont invalides. Veuillez les sélectionner à nouveau.');
      return;
    }

    setSaving(true);
    setUploadProgress(0);

    const dataToSave = {
      photoProfilUri: profilePic,
      cniRectoUri: cniRecto,
      cniVersoUri: cniVerso,
      addresse: address,
      CNIDateDelivrer: formatDate(cniCreationDate),
      cniExpirationDate: formatDate(cniExpirationDate),
      cniNumber,
      statut: 2,
      timestamp: Date.now(),
    };

    const queueData = async () => {
      const queueKey = `profileQueue_${docId}`;
      const existingQueue = await AsyncStorage.getItem(queueKey);
      const queue = existingQueue ? JSON.parse(existingQueue) : [];
      queue.push(dataToSave);
      await AsyncStorage.setItem(queueKey, JSON.stringify(queue));
      console.log('Données mises en file d’attente pour synchronisation :', dataToSave);
    };

    const syncQueue = async () => {
      const queueKey = `profileQueue_${docId}`;
      const existingQueue = await AsyncStorage.getItem(queueKey);
      if (!existingQueue) return;

      const queue = JSON.parse(existingQueue);
      for (const item of queue) {
        try {
          const [uriProfilePic, uriCniRecto, uriCniVerso] = await Promise.all([
            uploadImageNew(item.photoProfilUri, 'imagesProfils', (progress) => setUploadProgress(progress / 3)),
            uploadImageNew(item.cniRectoUri, 'imagesCNI', (progress) => setUploadProgress(33 + progress / 3)),
            uploadImageNew(item.cniVersoUri, 'imagesCNI', (progress) => setUploadProgress(66 + progress / 3)),
          ]);

          const datasUpdateUser = {
            photoProfil: uriProfilePic.url,
            cniRecto: uriCniRecto.url,
            cniVerso: uriCniVerso.url,
            addresse: item.addresse,
            CNIDateDelivrer: item.CNIDateDelivrer,
            cniExpirationDate: item.cniExpirationDate,
            cniNumber: item.cniNumber,
            statut: item.statut,
          };

          await updateDocument('Users', user?.uid, datasUpdateUser);
          console.log('Élément synchronisé depuis la file d’attente :', item);
        } catch (error) {
          console.error('Erreur lors de la synchronisation d’un élément en file d’attente :', error);
          return;
        }
      }
      await AsyncStorage.removeItem(queueKey);
    };

    try {
      const [uriProfilePic, uriCniRecto, uriCniVerso] = await Promise.all([
        uploadImageNew(profilePic, 'imagesProfils', (progress) => setUploadProgress(progress / 3)),
        uploadImageNew(cniRecto, 'imagesCNI', (progress) => setUploadProgress(33 + progress / 3)),
        uploadImageNew(cniVerso, 'imagesCNI', (progress) => setUploadProgress(66 + progress / 3)),
      ]);

      const datasUpdateUser = {
        photoProfil: uriProfilePic.url,
        cniRecto: uriCniRecto.url,
        cniVerso: uriCniVerso.url,
        addresse: address,
        CNIDateDelivrer: formatDate(cniCreationDate),
        cniExpirationDate: formatDate(cniExpirationDate),
        cniNumber,
        statut: 2,
      };

      await updateDocument('Users', user?.uid, datasUpdateUser);
      await syncQueue();
      Alert.alert('Succès', 'Profil soumis avec succès !');
      navigation.goBack();
    } catch (error) {
      console.error('Erreur lors de la sauvegarde du profil :', error.message, error.stack);
      await queueData();
      Alert.alert(
        'Échec de l’envoi',
        'Vos données ont été enregistrées localement et seront synchronisées automatiquement plus tard.'
      );
      navigation.goBack();

      const retrySync = async () => {
        try {
          await syncQueue();
          console.log('Synchronisation en arrière-plan terminée');
        } catch (retryError) {
          console.error('Échec de la synchronisation en arrière-plan :', retryError);
          setTimeout(retrySync, 10000);
        }
      };
      setTimeout(retrySync, 5000);
    } finally {
      setSaving(false);
      setUploadProgress(null);
    }
  }, [
    profilePic,
    cniRecto,
    cniVerso,
    address,
    cniCreationDate,
    cniExpirationDate,
    cniNumber,
    docId,
    navigation,
    userConnect,
  ]);

  const onCreationDateChange = (event, selectedDate) => {
    setShowCreationPicker(Platform.OS === 'ios');
    if (selectedDate) {
      setCniCreationDate(selectedDate);
    }
  };

  const onExpirationDateChange = (event, selectedDate) => {
    setShowExpirationPicker(Platform.OS === 'ios');
    if (selectedDate) {
      setCniExpirationDate(selectedDate);
    }
  };

  if (loading) {
    return (
      <LinearGradient colors={['#F0F4F8', '#E0E7EF']} style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#192340" />
        <Text style={styles.loadingText}>Chargement du profil...</Text>
      </LinearGradient>
    );
  }

  if (userStatut === 2) {
    return (
      <LinearGradient colors={['#E0E7EF', '#F0F4F8']} style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#192340" />
        <LinearGradient colors={['#192340', '#2D3A60']} style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Profil en Examen</Text>
          <View style={styles.placeholder} />
        </LinearGradient>
        <View style={styles.reviewContainer}>
          <Ionicons name="hourglass-outline" size={60} color="#F59E0B" />
          <Text style={styles.reviewText}>Votre profil est en cours d’examen</Text>
          <Text style={styles.reviewSubtext}>
            Nous vérifions vos informations. Cela peut prendre quelques jours. Merci de votre patience !
          </Text>
          <TouchableOpacity style={styles.backButtonReview} onPress={() => navigation.goBack()}>
            <Text style={styles.backButtonText}>Retour</Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#E0E7EF', '#F0F4F8']} style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#192340" />
      <LinearGradient colors={['#192340', '#2D3A60']} style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Complétez Votre Profil</Text>
        <View style={styles.placeholder} />
      </LinearGradient>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Photo de Profil</Text>
          <TouchableOpacity style={styles.imageContainer} onPress={() => pickImage(setProfilePic)}>
            {profilePic ? (
              <Image source={{ uri: profilePic }} style={styles.profileImage} />
            ) : (
              <Ionicons name="camera-outline" size={40} color="#6B7280" />
            )}
            <Text style={styles.imageText}>{profilePic ? 'Changer' : 'Ajouter une photo'}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Carte Nationale d’Identité</Text>
          <View style={styles.imageRow}>
            <Text style={styles.label}>Recto CNI</Text>
            <TouchableOpacity style={styles.imageContainerSmall} onPress={() => pickImage(setCniRecto)}>
              {cniRecto ? (
                <Image source={{ uri: cniRecto }} style={styles.cniImage} />
              ) : (
                <Ionicons name="card-outline" size={30} color="#6B7280" />
              )}
              <Text style={styles.imageTextSmall}>{cniRecto ? 'Changer' : 'Ajouter'}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.imageRow}>
            <Text style={styles.label}>Verso CNI</Text>
            <TouchableOpacity style={styles.imageContainerSmall} onPress={() => pickImage(setCniVerso)}>
              {cniVerso ? (
                <Image source={{ uri: cniVerso }} style={styles.cniImage} />
              ) : (
                <Ionicons name="card-outline" size={30} color="#6B7280" />
              )}
              <Text style={styles.imageTextSmall}>{cniVerso ? 'Changer' : 'Ajouter'}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.label}>Date de création CNI</Text>
            <TouchableOpacity style={styles.dateInput} onPress={() => setShowCreationPicker(true)}>
              <Text style={styles.dateText}>
                {cniCreationDate ? formatDate(cniCreationDate) : 'Sélectionnez une date'}
              </Text>
              <Ionicons name="calendar-outline" size={20} color="#6B7280" />
            </TouchableOpacity>
            {showCreationPicker && (
              <DateTimePicker
                value={cniCreationDate || new Date()}
                mode="date"
                display={Platform.OS === 'ios' ? 'inline' : 'default'}
                onChange={onCreationDateChange}
                maximumDate={new Date()}
              />
            )}
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.label}>Date d’expiration CNI</Text>
            <TouchableOpacity style={styles.dateInput} onPress={() => setShowExpirationPicker(true)}>
              <Text style={styles.dateText}>
                {cniExpirationDate ? formatDate(cniExpirationDate) : 'Sélectionnez une date'}
              </Text>
              <Ionicons name="calendar-outline" size={20} color="#6B7280" />
            </TouchableOpacity>
            {showExpirationPicker && (
              <DateTimePicker
                value={cniExpirationDate || new Date()}
                mode="date"
                display={Platform.OS === 'ios' ? 'inline' : 'default'}
                onChange={onExpirationDateChange}
                minimumDate={new Date()}
              />
            )}
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.label}>Numéro de CNI</Text>
            <TextInput
              style={styles.input}
              placeholder="Entrez votre numéro de CNI"
              value={cniNumber}
              onChangeText={setCniNumber}
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Adresse</Text>
          <View style={styles.inputContainer}>
            <TextInput
              style={[styles.input, styles.multilineInput]}
              placeholder="Entrez votre adresse complète"
              value={address}
              onChangeText={setAddress}
              multiline
            />
          </View>
        </View>

        <TouchableOpacity style={styles.saveButton} onPress={saveProfile} disabled={saving}>
          <LinearGradient
            colors={saving ? ['#6B7280', '#4B5563'] : ['#192340', '#2D3A60']}
            style={styles.saveGradient}
          >
            {saving ? (
              <>
                <ActivityIndicator size="small" color="#FFFFFF" style={styles.activityIndicator} />
                <Text style={styles.saveButtonText}>
                  {uploadProgress !== null && uploadProgress > 0
                    ? `Téléchargement : ${Math.round(uploadProgress)}%`
                    : 'Enregistrement...'}
                </Text>
              </>
            ) : (
              <>
                <Ionicons name="save-outline" size={24} color="#FFFFFF" />
                <Text style={styles.saveButtonText}>Soumettre</Text>
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>

      {/* Modal pour la galerie */}
      <Modal visible={showGalleryModal} animationType="slide" onRequestClose={() => setShowGalleryModal(false)}>
        <LinearGradient colors={['#E0E7EF', '#F0F4F8']} style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowGalleryModal(false)}>
              <Ionicons name="close" size={28} color="#192340" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Choisir une photo</Text>
            <View style={styles.placeholder} />
          </View>
          {galleryImages.length === 0 ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#192340" />
              <Text style={styles.loadingText}>Chargement des images...</Text>
            </View>
          ) : (
            <FlatList
              data={galleryImages}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <TouchableOpacity onPress={() => selectImageFromGallery(item.uri)}>
                  <Image source={{ uri: item.uri }} style={styles.galleryImage} />
                </TouchableOpacity>
              )}
              numColumns={3}
              contentContainerStyle={styles.galleryList}
            />
          )}
        </LinearGradient>
      </Modal>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    padding: 20,
    paddingTop: 40,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    elevation: 5,
  },
  backButton: {
    padding: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 50,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  placeholder: { width: 40 },
  scrollContent: { padding: 15 },
  section: {
    backgroundColor: '#FFFFFF',
    marginBottom: 15,
    borderRadius: 15,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#192340',
    marginBottom: 15,
  },
  imageContainer: {
    alignItems: 'center',
    padding: 20,
    borderWidth: 2,
    borderColor: '#E5E7EB',
    borderStyle: 'dashed',
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
  },
  profileImage: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
    borderColor: '#192340',
  },
  imageText: {
    marginTop: 10,
    color: '#F05A25',
    fontSize: 16,
    fontWeight: '500',
  },
  imageRow: { marginBottom: 20 },
  imageContainerSmall: {
    alignItems: 'center',
    padding: 15,
    borderWidth: 2,
    borderColor: '#E5E7EB',
    borderStyle: 'dashed',
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
  },
  cniImage: {
    width: 150,
    height: 100,
    borderRadius: 8,
  },
  imageTextSmall: {
    marginTop: 5,
    color: '#F05A25',
    fontSize: 14,
    fontWeight: '500',
  },
  inputContainer: { marginBottom: 15 },
  label: {
    fontSize: 16,
    color: '#192340',
    marginBottom: 5,
    fontWeight: '500',
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    color: '#192340',
    backgroundColor: '#FFFFFF',
  },
  dateInput: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    padding: 12,
    backgroundColor: '#FFFFFF',
  },
  dateText: {
    fontSize: 16,
    color: '#192340',
  },
  multilineInput: {
    height: 80,
    textAlignVertical: 'top',
  },
  saveButton: {
    margin: 15,
    borderRadius: 12,
    overflow: 'hidden',
  },
  saveGradient: {
    flexDirection: 'row',
    padding: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 10,
    textAlign: 'center',
    flex: 1,
  },
  activityIndicator: {
    marginRight: 10,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 16,
    color: '#192340',
    marginTop: 10,
    fontWeight: '500',
  },
  reviewContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  reviewText: {
    fontSize: 22,
    fontWeight: '600',
    color: '#192340',
    textAlign: 'center',
    marginVertical: 20,
  },
  reviewSubtext: {
    fontSize: 16,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 30,
  },
  backButtonReview: {
    backgroundColor: '#192340',
    paddingVertical: 12,
    paddingHorizontal: 25,
    borderRadius: 25,
  },
  backButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  modalContainer: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#D1D5DB',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#192340',
  },
  galleryList: { padding: 10 },
  galleryImage: {
    width: 100,
    height: 100,
    margin: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
});

export default React.memo(ProfileProprio);