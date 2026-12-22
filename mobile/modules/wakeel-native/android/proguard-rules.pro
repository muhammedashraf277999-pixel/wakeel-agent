# The class loader of the phone checks the package name of these two callbacks.
-keep class android.print.RealText** { *; }
-dontwarn com.gemalto.jp2.**
-dontwarn org.bouncycastle.**
-dontwarn javax.naming.**
